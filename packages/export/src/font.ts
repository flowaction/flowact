/**
 * Reads what text layout needs from a consumer font: the table directory (one face of a collection), `cmap`, `hmtx`,
 * `head`, `hhea`, `maxp` and the PostScript name. See the OpenType spec
 * (https://learn.microsoft.com/en-us/typography/opentype/spec/otff, .../cmap, .../hmtx, .../head, .../hhea,
 * .../maxp, .../name).
 */

export type OutputErrorCode = 'font-format' | 'color' | 'image' | 'rtl-direction' | 'rtl-text';

/** A text line `toPdf` refuses with `'rtl-text'`. `page` and `line` count from 0, lines in scene item order. */
export interface RefusedTextLine {
  readonly page: number;
  readonly line: number;
  readonly text: string;
  /** The right-to-left or bidi control code points the line holds, once each, in text order. */
  readonly codePoints: readonly number[];
}

export class OutputError extends Error {
  override readonly name = 'OutputError';
  readonly code: OutputErrorCode;
  /** The refused lines for `'rtl-text'`, else empty. */
  readonly lines: readonly RefusedTextLine[];
  constructor(code: OutputErrorCode, message: string, lines: readonly RefusedTextLine[] = []) {
    super(message);
    this.code = code;
    this.lines = lines;
  }
}

/** Outline table of the face: TrueType `glyf` or `CFF `. */
export type FontOutline = 'glyf' | 'cff';

export interface Font {
  /** The bytes `readFont` was given, not copied. A collection keeps all its faces; `face` picks one. */
  readonly bytes: Uint8Array;
  readonly face: number;
  /** PostScript name (name ID 6), or '' when the font has none. */
  readonly name: string;
  readonly outline: FontOutline;
  readonly unitsPerEm: number;
  /** `hhea` ascender and descender, in font units. */
  readonly ascent: number;
  readonly descent: number;
  readonly glyphCount: number;
  /** Glyph id `cmap` maps the code point to, 0 (`.notdef`) when the font has no glyph for it. */
  glyph(codePoint: number): number;
  /** Advance width of the glyph from `hmtx`, in font units. */
  advance(glyph: number): number;
}

/** Font program for one PDF embedding, from `subsetGlyf` or `subsetCff`. */
export interface FontSubset {
  /** `subsetGlyf`: a standalone TrueType sfnt. `subsetCff`: a `CFF ` table. */
  readonly bytes: Uint8Array;
  /**
   * Original glyph id of each subset glyph: index = subset glyph id, `glyphs[0] === 0` (`.notdef`). `subsetGlyf` lists
   * each glyph once in ascending order; `subsetCff` keeps the requested order and repeats, and its subset glyph id is
   * the CID.
   */
  readonly glyphs: readonly number[];
}

export interface ReadFontOptions {
  /** Face index inside a TrueType Collection. Default 0. */
  readonly face?: number;
}

interface FontTable {
  readonly offset: number;
  readonly length: number;
}

const tagAt = (b: Uint8Array, o: number): string => String.fromCharCode(b[o]!, b[o + 1]!, b[o + 2]!, b[o + 3]!);
const formatError = (message: string): OutputError => new OutputError('font-format', message);

/** Table records of one face, every record checked to lie inside `bytes`. */
export function tableDirectory(bytes: Uint8Array, face = 0): Map<string, FontTable> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12) throw formatError('font is shorter than an sfnt header');
  let dir = 0;
  if (tagAt(bytes, 0) === 'ttcf') {
    const count = v.getUint32(8);
    if (!Number.isInteger(face) || face < 0 || face >= count) throw formatError(`face ${face} is out of range: the collection has ${count}`);
    if (bytes.length < 16 + 4 * face) throw formatError('collection header is truncated');
    dir = v.getUint32(12 + 4 * face);
  } else if (face !== 0) {
    throw formatError(`face ${face} given for a font that is not a collection`);
  }
  if (dir + 12 > bytes.length) throw formatError('table directory is outside the font');
  const version = tagAt(bytes, dir);
  if (version === 'wOFF' || version === 'wOF2') throw formatError('WOFF and WOFF2 are not read: pass the decompressed font');
  if (v.getUint32(dir) !== 0x00010000 && version !== 'OTTO' && version !== 'true') throw formatError('not an OpenType or TrueType font');
  const count = v.getUint16(dir + 4);
  if (dir + 12 + 16 * count > bytes.length) throw formatError('table directory is truncated');
  const tables = new Map<string, FontTable>();
  for (let i = 0; i < count; i++) {
    const r = dir + 12 + 16 * i, offset = v.getUint32(r + 8), length = v.getUint32(r + 12);
    if (offset + length > bytes.length) throw formatError(`table '${tagAt(bytes, r)}' lies outside the font`);
    tables.set(tagAt(bytes, r), { offset, length });
  }
  return tables;
}

export function readFont(bytes: Uint8Array, options: ReadFontOptions = {}): Font {
  const face = options.face ?? 0;
  const tables = tableDirectory(bytes, face);
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const table = (tag: string, min: number): number => {
    const t = tables.get(tag);
    if (!t) throw formatError(`font has no '${tag}' table`);
    if (t.length < min) throw formatError(`'${tag}' table is truncated`);
    return t.offset;
  };
  const outline: FontOutline | undefined = tables.has('glyf') ? 'glyf' : tables.has('CFF ') ? 'cff' : undefined;
  if (!outline) {
    throw formatError(tables.has('CFF2') ? 'CFF2 outlines are not read' : 'font has neither glyf nor CFF outlines');
  }
  const head = table('head', 54), hhea = table('hhea', 36), maxp = table('maxp', 6);
  const unitsPerEm = v.getUint16(head + 18), metrics = v.getUint16(hhea + 34), glyphCount = v.getUint16(maxp + 4);
  if (unitsPerEm === 0) throw formatError('head.unitsPerEm is 0');
  if (metrics === 0) throw formatError('hhea.numberOfHMetrics is 0');
  const hmtx = table('hmtx', 4 * metrics);
  const cmap = tables.get('cmap');
  if (!cmap) throw formatError("font has no 'cmap' table");
  const lookup = cmapLookup(v, cmap);
  const cache = new Map<number, number>();
  return {
    bytes,
    face,
    name: postScriptName(bytes, v, tables.get('name')),
    outline,
    unitsPerEm,
    ascent: v.getInt16(hhea + 4),
    descent: v.getInt16(hhea + 6),
    glyphCount,
    glyph(codePoint) {
      let g = cache.get(codePoint);
      if (g === undefined) {
        g = lookup(codePoint);
        if (g >= glyphCount) g = 0;
        cache.set(codePoint, g);
      }
      return g;
    },
    advance: (glyph) => v.getUint16(hmtx + 4 * Math.min(Math.max(glyph, 0), metrics - 1)),
  };
}

/**
 * Code point to glyph id through the first Unicode subtable (platform 0, or 3 with encoding 1 or 10) in format 12,
 * else format 4. Looks up one code point at a time by binary search instead of building the whole map. Every lookup
 * read stays inside the subtable's own length, checked here so a bad subtable fails in `readFont`.
 */
function cmapLookup(v: DataView, cmap: FontTable): (codePoint: number) => number {
  const end = cmap.offset + cmap.length;
  if (cmap.length < 4) throw formatError("'cmap' table is truncated");
  const subtables: number[] = [];
  const count = v.getUint16(cmap.offset + 2);
  if (cmap.offset + 4 + 8 * count > end) throw formatError("'cmap' table is truncated");
  for (let i = 0; i < count; i++) {
    const r = cmap.offset + 4 + 8 * i, platform = v.getUint16(r), encoding = v.getUint16(r + 2);
    const at = cmap.offset + v.getUint32(r + 4);
    if ((platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10))) && at + 8 <= end) subtables.push(at);
  }
  const f12 = subtables.find((o) => v.getUint16(o) === 12);
  if (f12 !== undefined) {
    if (f12 + 16 > end) throw formatError("'cmap' format 12 subtable is truncated");
    const groups = v.getUint32(f12 + 12);
    if (f12 + 16 + 12 * groups > Math.min(end, f12 + v.getUint32(f12 + 4))) throw formatError("'cmap' format 12 subtable is truncated");
    return (cp) => {
      let lo = 0, hi = groups - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1, r = f12 + 16 + 12 * mid;
        if (cp < v.getUint32(r)) hi = mid - 1;
        else if (cp > v.getUint32(r + 4)) lo = mid + 1;
        else return v.getUint32(r + 8) + cp - v.getUint32(r);
      }
      return 0;
    };
  }
  const f4 = subtables.find((o) => v.getUint16(o) === 4);
  if (f4 === undefined) throw formatError("font has no Unicode 'cmap' subtable in format 4 or 12");
  const segX2 = v.getUint16(f4 + 6), limit = Math.min(end, f4 + v.getUint16(f4 + 2));
  if (segX2 < 2 || segX2 % 2) throw formatError(`'cmap' format 4 segCountX2 is ${segX2}`);
  const ends = f4 + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
  if (ranges + segX2 > limit) throw formatError("'cmap' format 4 subtable is truncated");
  return (cp) => {
    if (cp > 0xffff) return 0;
    let lo = 0, hi = segX2 / 2 - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (v.getUint16(ends + 2 * mid) < cp) lo = mid + 1;
      else hi = mid;
    }
    const start = v.getUint16(starts + 2 * lo);
    if (cp < start || cp > v.getUint16(ends + 2 * lo)) return 0;
    const delta = v.getUint16(deltas + 2 * lo), range = v.getUint16(ranges + 2 * lo);
    if (range === 0) return (cp + delta) & 0xffff;
    const at = ranges + 2 * lo + range + 2 * (cp - start);
    if (at + 2 > limit) return 0;
    const g = v.getUint16(at);
    return g === 0 ? 0 : (g + delta) & 0xffff;
  };
}

/** Name ID 6 from a Windows or Unicode (UTF-16BE) or Macintosh (single-byte) record, or ''. */
function postScriptName(bytes: Uint8Array, v: DataView, name: FontTable | undefined): string {
  if (!name || name.length < 6) return '';
  const o = name.offset, count = v.getUint16(o + 2), storage = o + v.getUint16(o + 4), end = o + name.length;
  for (let i = 0; i < count && o + 18 + 12 * i <= end; i++) {
    const r = o + 6 + 12 * i, platform = v.getUint16(r);
    if (v.getUint16(r + 6) !== 6) continue;
    const from = storage + v.getUint16(r + 10), length = v.getUint16(r + 8);
    if (from + length > end) continue;
    if (platform === 1) return String.fromCharCode(...bytes.subarray(from, from + length));
    let s = '';
    for (let k = 0; k + 1 < length; k += 2) s += String.fromCharCode(v.getUint16(from + k));
    return s;
  }
  return '';
}
