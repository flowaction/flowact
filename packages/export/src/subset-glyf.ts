/**
 * TrueType subset for a PDF `FontFile2` (ISO 32000-1 9.9): the used glyphs, every glyph a composite reaches and
 * `.notdef`, renumbered in original id order. One face of a collection comes out as a standalone font. See
 * the OpenType spec (https://learn.microsoft.com/en-us/typography/opentype/spec/otff, .../glyf, .../loca, .../head,
 * .../hhea, .../hmtx, .../maxp, .../cmap) and ISO 32000-1.
 */

import { type Font, type FontSubset, OutputError, tableDirectory } from './font.ts';

const formatError = (message: string): OutputError => new OutputError('font-format', message);
const view = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);

// Composite glyph flags (glyf, "Composite glyph description").
const ARG_1_AND_2_ARE_WORDS = 0x1, WE_HAVE_A_SCALE = 0x8, MORE_COMPONENTS = 0x20, WE_HAVE_AN_X_AND_Y_SCALE = 0x40,
  WE_HAVE_A_TWO_BY_TWO = 0x80;

/** Byte offsets of the component glyph ids in one glyph's data; none for a simple or empty glyph. */
function componentIdOffsets(d: Uint8Array, g: number): number[] {
  if (d.length === 0) return [];
  if (d.length < 10) throw formatError(`glyph ${g} is shorter than a glyph header`);
  const v = view(d);
  if (v.getInt16(0) >= 0) return [];
  const out: number[] = [];
  let o = 10;
  for (let flags = MORE_COMPONENTS; flags & MORE_COMPONENTS;) {
    if (o + 4 > d.length) throw formatError(`composite glyph ${g} is truncated`);
    flags = v.getUint16(o);
    out.push(o + 2);
    o += 4 + (flags & ARG_1_AND_2_ARE_WORDS ? 4 : 2) +
      (flags & WE_HAVE_A_SCALE ? 2 : flags & WE_HAVE_AN_X_AND_Y_SCALE ? 4 : flags & WE_HAVE_A_TWO_BY_TWO ? 8 : 0);
  }
  if (o > d.length) throw formatError(`composite glyph ${g} is truncated`);
  return out;
}

// readFont and PDF readers that parse the program as a font need a cmap. This format 4 subtable has only the final
// 0xFFFF segment, so it maps nothing: a PDF reaches the glyphs through CIDToGIDMap (ISO 32000-1 9.7.4.2).
const EMPTY_CMAP = Uint8Array.of(
  0, 0, 0, 1, 0, 3, 0, 1, 0, 0, 0, 12,
  0, 4, 0, 24, 0, 0, 0, 2, 0, 2, 0, 0, 0, 0, 0xff, 0xff, 0, 0, 0xff, 0xff, 0, 1, 0, 0,
);

/**
 * Font program with only `used`, the glyphs their composites reach (recursively) and `.notdef`. Glyph ids are
 * renumbered in original order, so the subset id of glyph `g` is `glyphs.indexOf(g)`. The sfnt has `head`, `hhea`,
 * `maxp`, `hmtx`, long `loca`, `glyf`, a `cmap` that maps nothing, and `cvt `, `fpgm`, `prep` when the face has them.
 */
export function subsetGlyf(font: Font, used: Iterable<number>): FontSubset {
  if (font.outline !== 'glyf') throw formatError('subsetGlyf needs TrueType glyf outlines, the font has CFF');
  const b = font.bytes, v = view(b), tables = tableDirectory(b, font.face), n = font.glyphCount;
  const table = (tag: string): { offset: number; length: number } => {
    const t = tables.get(tag);
    if (!t) throw formatError(`font has no '${tag}' table`);
    return t;
  };
  const head = table('head'), hhea = table('hhea'), hmtx = table('hmtx'), loca = table('loca'), glyf = table('glyf');
  const long = v.getInt16(head.offset + 50) === 1;
  if (loca.length < (n + 1) * (long ? 4 : 2)) throw formatError("'loca' table is truncated");
  const at = (g: number): number => (long ? v.getUint32(loca.offset + 4 * g) : 2 * v.getUint16(loca.offset + 2 * g));
  const data = (g: number): Uint8Array => {
    const from = at(g), to = at(g + 1);
    if (from > to || to > glyf.length) throw formatError(`glyph ${g} lies outside 'glyf'`);
    return b.subarray(glyf.offset + from, glyf.offset + to);
  };
  const metrics = v.getUint16(hhea.offset + 34);
  const lsb = (g: number): number => {
    const o = g < metrics ? 4 * g + 2 : 4 * metrics + 2 * (g - metrics);
    if (o + 2 > hmtx.length) throw formatError("'hmtx' table is truncated");
    return v.getInt16(hmtx.offset + o);
  };

  const keep = new Set([0]), todo = [0];
  for (const g of used) {
    if (!Number.isInteger(g) || g < 0 || g >= n) throw new RangeError(`glyph ${g} is not in the font (${n} glyphs)`);
    if (!keep.has(g)) { keep.add(g); todo.push(g); }
  }
  for (let g = todo.pop(); g !== undefined; g = todo.pop()) {
    const d = data(g), dv = view(d);
    for (const o of componentIdOffsets(d, g)) {
      const c = dv.getUint16(o);
      if (c >= n) throw formatError(`composite glyph ${g} refers to glyph ${c}, past the last glyph`);
      if (!keep.has(c)) { keep.add(c); todo.push(c); }
    }
  }

  const glyphs = [...keep].sort((x, y) => x - y);
  const newId = new Map(glyphs.map((g, i) => [g, i]));
  const count = glyphs.length, outLoca = new DataView(new ArrayBuffer(4 * (count + 1))), outHmtx = new DataView(new ArrayBuffer(4 * count));
  const parts: Uint8Array[] = [];
  let size = 0;
  for (const [i, g] of glyphs.entries()) {
    const src = data(g), d = new Uint8Array((src.length + 3) & ~3), dv = view(d);
    d.set(src);
    for (const o of componentIdOffsets(d, g)) dv.setUint16(o, newId.get(dv.getUint16(o))!);
    outLoca.setUint32(4 * i, size);
    outHmtx.setUint16(4 * i, font.advance(g));
    outHmtx.setInt16(4 * i + 2, lsb(g));
    parts.push(d);
    size += d.length;
  }
  outLoca.setUint32(4 * count, size);

  // Not b.slice: on a Node Buffer (readFileSync) slice is a view, and the edits below would write into the caller's font.
  const copy = (t: { offset: number; length: number }): Uint8Array => new Uint8Array(b.subarray(t.offset, t.offset + t.length));
  const outHead = copy(head), outHhea = copy(hhea), outMaxp = copy(table('maxp'));
  view(outHead).setUint32(8, 0);
  view(outHead).setInt16(50, 1);
  view(outHhea).setUint16(34, count);
  view(outMaxp).setUint16(4, count);
  const out = new Map<string, Uint8Array>([
    ['cmap', EMPTY_CMAP], ['head', outHead], ['hhea', outHhea], ['maxp', outMaxp],
    ['hmtx', new Uint8Array(outHmtx.buffer)], ['loca', new Uint8Array(outLoca.buffer)], ['glyf', concat(parts, size)],
  ]);
  // ISO 32000-1 9.9: a TrueType font program keeps its hinting tables.
  for (const tag of ['cvt ', 'fpgm', 'prep']) {
    const t = tables.get(tag);
    if (t) out.set(tag, copy(t));
  }
  return { bytes: sfnt(out), glyphs };
}

function concat(parts: readonly Uint8Array[], size: number): Uint8Array {
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

function checksum(b: Uint8Array): number {
  const v = view(b);
  let sum = 0;
  for (let i = 0; i < b.length; i += 4) sum = (sum + v.getUint32(i)) >>> 0;
  return sum;
}

/** sfnt from tag to table bytes: tables sorted by tag and 4-byte aligned, checksums and head.checksumAdjustment set. */
export function sfnt(tables: ReadonlyMap<string, Uint8Array>): Uint8Array {
  const tags = [...tables.keys()].sort();
  const padded = tags.map((tag) => {
    const t = tables.get(tag)!, p = new Uint8Array((t.length + 3) & ~3);
    p.set(t);
    return p;
  });
  const dirSize = 12 + 16 * tags.length;
  const out = new Uint8Array(dirSize + padded.reduce((s, p) => s + p.length, 0)), v = view(out);
  const pow = 2 ** Math.floor(Math.log2(tags.length));
  v.setUint32(0, tables.has('CFF ') ? 0x4f54544f : 0x00010000); // 'OTTO' for CFF outlines
  v.setUint16(4, tags.length);
  v.setUint16(6, 16 * pow);
  v.setUint16(8, Math.log2(pow));
  v.setUint16(10, 16 * (tags.length - pow));
  let offset = dirSize, headAt = 0;
  for (const [i, tag] of tags.entries()) {
    const r = 12 + 16 * i, p = padded[i]!;
    for (let k = 0; k < 4; k++) out[r + k] = tag.charCodeAt(k);
    v.setUint32(r + 4, checksum(p));
    v.setUint32(r + 8, offset);
    v.setUint32(r + 12, tables.get(tag)!.length);
    if (tag === 'head') headAt = offset;
    out.set(p, offset);
    offset += p.length;
  }
  v.setUint32(headAt + 8, (0xb1b0afba - checksum(out)) >>> 0);
  return out;
}
