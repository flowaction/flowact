/**
 * Text for the PDF writer: line layout in drawing order, and one embedded composite font per consumer font. Each font
 * is a Type0 font with `/Identity-H` over a CIDFontType2 (`glyf` subset, `FontFile2`, `CIDToGIDMap`) or a
 * CIDFontType0 (`CFF ` subset, `FontFile3` `/CIDFontType0C`), `W` widths from `hmtx` and a `ToUnicode` CMap. See
 * ISO 32000-1:2008 9.4 (text objects), 9.7 (composite fonts), 9.8 (font descriptors), 9.9 (embedded font programs)
 * and 9.10.3 (ToUnicode CMaps).
 */
import { bidiLevels, mirror, visualOrder } from './bidi.ts';
import { type Font, OutputError, type RefusedTextLine, tableDirectory } from './font.ts';
import { hasForm, joiningForms, scriptTags, shapeRun } from './gsub.ts';
import { num, stream } from './pdf.ts';
import { RTL_RANGES, type Scene, type SceneItem, type SceneText } from './scene.ts';
import { subsetCff } from './subset-cff.ts';
import { subsetGlyf } from './subset-glyf.ts';
import { crc32, utf8 } from './zip.ts';

function* texts(items: readonly SceneItem[]): Generator<SceneText> {
  for (const item of items) {
    if (item.kind === 'text') yield item;
    else if (item.kind === 'clip' || item.kind === 'group') yield* texts(item.items);
  }
}

/** The characters of a line with the font each draws with and the run each belongs to. */
function lineChars(page: Scene, t: SceneText): { cp: number; font: Font | null; run: number }[] {
  return t.runs.flatMap((run, r) => {
    const font = run.font === null ? null : runFont(page, run.font);
    return Array.from(run.text, (ch) => ({ cp: ch.codePointAt(0)!, font, run: r }));
  });
}

/**
 * Throws `'rtl-text'` with every line that holds a letter of a cursively joining right-to-left script whose joining
 * form (initial, medial or final) its font's `GSUB` has no feature for: drawn in its isolated form, the word would
 * read wrong.
 */
export function refuseJoining(pages: readonly Scene[]): void {
  const lines: RefusedTextLine[] = [];
  pages.forEach((page, p) => {
    let line = 0;
    for (const t of texts(page.items)) {
      if (BIDI.test(t.runs.map((r) => r.text).join(''))) {
        const chars = lineChars(page, t);
        const cps = chars.map((c) => c.cp);
        const forms = joiningForms(cps), tags = scriptTags(cps);
        const hits = chars.flatMap(({ cp, font }, i) => {
          const form = forms[i], tag = tags[i];
          return font && form && form !== 'isol' && tag && !hasForm(font, tag, form) ? [cp] : [];
        });
        if (hits.length) lines.push({ page: p, line, text: t.text, codePoints: [...new Set(hits)] });
      }
      line++;
    }
  });
  if (lines.length) {
    throw new OutputError('rtl-text', `toPdf: ${lines.length} text line(s) hold joining letters their font has no joining forms for; print them to PDF instead`, lines);
  }
}

/** A glyph to draw: its id in the font and the text it stands for in `ToUnicode`. */
export interface Glyph {
  readonly id: number;
  readonly text: string;
}

/** Glyphs of one font drawn side by side over `width` px. `font` null leaves the width blank (missing glyphs). */
export interface Segment {
  readonly font: Font | null;
  readonly glyphs: readonly Glyph[];
  readonly width: number;
}

const BIDI = new RegExp(`[\\p{Bidi_Control}${RTL_RANGES}]`, 'u');
// By page, then line: one line object may sit on pages with other fonts or another direction.
const laid = new WeakMap<Scene, WeakMap<SceneText, readonly Segment[]>>();

/**
 * The line in drawing order, left to right, with the scene's widths (the runs scaled to the line `width`). A line of a
 * left-to-right page without right-to-left characters or bidi controls draws its runs as they are. Any other line is
 * reordered by the bidi algorithm with the direction of its first strong letter as paragraph direction, the page
 * direction when it has none, as the components show their text on screen; letters of a joining script take
 * the glyphs of their joining forms and ligatures from the font, and a character at an odd level draws the glyph of
 * its mirrored character when the font has one.
 */
export function segments(page: Scene, t: SceneText): readonly Segment[] {
  let lines = laid.get(page);
  if (!lines) laid.set(page, (lines = new WeakMap()));
  const done = lines.get(t);
  if (done) return done;
  let out: Segment[];
  if (page.direction === 'ltr' && !BIDI.test(t.runs.map((r) => r.text).join(''))) {
    const total = t.runs.reduce((sum, r) => sum + r.width, 0);
    const k = total > 0 ? t.width / total : 1;
    out = t.runs.map((run) => {
      const font = run.font === null ? null : runFont(page, run.font);
      return { font, glyphs: font ? Array.from(run.text, (ch) => ({ id: font.glyph(ch.codePointAt(0)!), text: ch })) : [], width: run.width * k };
    });
  } else {
    const chars = lineChars(page, t);
    const cps = chars.map((c) => c.cp);
    const { levels } = bidiLevels(cps, 'auto', page.direction);
    // Joining runs (one font, one script) shape in logical order; a ligature's glyph sits on its first character.
    const shaped: (Glyph | null | undefined)[] = [];
    const forms = joiningForms(cps), tags = scriptTags(cps);
    for (let i = 0; i < chars.length; ) {
      const { font } = chars[i]!, tag = tags[i];
      let j = i + 1;
      if (font && tag) {
        while (j < chars.length && chars[j]!.font === font && tags[j] === tag) j++;
        shapeRun(font, tag, cps.slice(i, j), forms.slice(i, j)).forEach((g, n) => (shaped[i + n] = g));
      }
      i = j;
    }
    // Each character's share of its run (runs scaled to the line width), by the advance of the glyph it draws.
    const total = t.runs.reduce((sum, r) => sum + r.width, 0);
    const k = total > 0 ? t.width / total : 1;
    const advance = chars.map(({ cp, font }, i) => (!font ? 1 : shaped[i] === null ? 0 : font.advance(shaped[i]?.id ?? font.glyph(cp))));
    const sums = t.runs.map(() => 0), counts = t.runs.map(() => 0);
    chars.forEach((c, i) => ((sums[c.run]! += advance[i]!), counts[c.run]!++));
    const share = (i: number): number => {
      const r = chars[i]!.run;
      return t.runs[r]!.width * k * (sums[r]! > 0 ? advance[i]! / sums[r]! : 1 / counts[r]!);
    };
    const order: { font: Font | null; glyphs: Glyph[]; width: number }[] = [];
    for (const i of visualOrder(levels)) {
      const { cp, font } = chars[i]!, width = share(i);
      let last = order.at(-1);
      if (last?.font !== font) order.push((last = { font, glyphs: [], width: 0 }));
      last.width += width;
      const glyph = shaped[i];
      if (!font || glyph === null) continue;
      const m = levels[i]! % 2 ? mirror(cp) : undefined;
      last.glyphs.push(glyph ?? { id: (m !== undefined && font.glyph(m)) || font.glyph(cp), text: String.fromCodePoint(cp) });
    }
    out = order;
  }
  lines.set(t, out);
  return out;
}

/** One embedded font: its Type0 object number and the CID of each glyph drawn with it, by `key`. */
export interface PdfFont {
  readonly ref: number;
  readonly cids: ReadonlyMap<string, number>;
}

const key = (g: Glyph): string => `${g.id} ${g.text}`;

/** Glyphs by the code points of their text, then by id. */
function byText(a: Glyph, b: Glyph): number {
  const x = Array.from(a.text, (ch) => ch.codePointAt(0)!), y = Array.from(b.text, (ch) => ch.codePointAt(0)!);
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i]! - y[i]!;
  return x.length - y.length || a.id - b.id;
}

/** The font a run draws with, from the page's own list. */
function runFont(page: Scene, index: number): Font {
  const font = page.fonts[index];
  if (!font) throw new RangeError(`toPdf: a text run uses font ${index}, but the page has ${page.fonts.length} fonts`);
  return font;
}

/**
 * Adds one Type0 font per font the pages draw text with, in first use order, and returns them by font. Every glyph
 * and text pair gets its own CID, in text code point order from 1, so two characters that share a glyph still map back
 * to their own text: CIDFontType2 points both CIDs at the glyph through `CIDToGIDMap`, `subsetCff` copies the glyph.
 */
export async function embedFonts(pages: readonly Scene[], add: (body: Uint8Array | string) => number): Promise<Map<Font, PdfFont>> {
  const used = new Map<Font, Map<string, Glyph>>();
  for (const page of pages) {
    for (const t of texts(page.items)) {
      for (const { font, glyphs } of segments(page, t)) {
        if (!font) continue;
        let set = used.get(font);
        if (!set) used.set(font, (set = new Map()));
        for (const g of glyphs) set.set(key(g), g);
      }
    }
  }
  const out = new Map<Font, PdfFont>();
  for (const [font, set] of used) {
    const glyphs = [...set.values()].sort(byText);
    if (glyphs.length > 0xfffe) throw new RangeError(`toPdf: font ${font.name} draws ${glyphs.length} characters, more than 65,534 CIDs`);
    out.set(font, { ref: await addFont(font, glyphs, add), cids: new Map(glyphs.map((g, i) => [key(g), i + 1])) });
  }
  return out;
}

/** A PDF name object: bytes outside `!`..`~` and the delimiters as `#xx` (7.3.5). */
const pdfName = (s: string): string =>
  `/${Array.from(utf8(s), (b) => (b < 0x21 || b > 0x7e || '#()<>[]{}/%'.includes(String.fromCharCode(b)) ? `#${b.toString(16).padStart(2, '0')}` : String.fromCharCode(b))).join('')}`;

async function addFont(font: Font, drawn: readonly Glyph[], add: (body: Uint8Array | string) => number): Promise<number> {
  const glyphs = drawn.map((g) => g.id);
  const cff = font.outline === 'cff';
  const subset = cff ? subsetCff(font, glyphs) : subsetGlyf(font, glyphs);
  // Subset tag (9.6.4): six capitals from a hash of the glyph list, so the same input gives the same bytes.
  let hash = crc32(utf8(`${font.name}:${glyphs.join(',')}`));
  let tag = '';
  for (let i = 0; i < 6; i++, hash = Math.floor(hash / 26)) tag += String.fromCharCode(65 + (hash % 26));
  const base = `${tag}+${font.name || 'Font'}`;

  const scale = 1000 / font.unitsPerEm;
  const head = tableDirectory(font.bytes, font.face).get('head')!;
  const v = new DataView(font.bytes.buffer, font.bytes.byteOffset + head.offset, head.length);
  const bbox = [36, 38, 40, 42].map((o) => num(v.getInt16(o) * scale)).join(' ');

  const file = add(await stream(cff ? '/Subtype /CIDFontType0C' : `/Length1 ${subset.bytes.length}`, subset.bytes));
  let gidMap = '';
  if (!cff) {
    const index = new Map(subset.glyphs.map((g, i) => [g, i]));
    const map = new Uint8Array(2 * (glyphs.length + 1));
    glyphs.forEach((g, i) => new DataView(map.buffer).setUint16(2 * (i + 1), index.get(g)!));
    gidMap = ` /CIDToGIDMap ${add(await stream('', map))} 0 R`;
  }
  const descriptor = add(
    `<< /Type /FontDescriptor /FontName ${pdfName(base)} /Flags 4 /FontBBox [${bbox}] /ItalicAngle 0 /Ascent ${num(font.ascent * scale)} ` +
      `/Descent ${num(font.descent * scale)} /CapHeight ${num(font.ascent * scale)} /StemV 80 /${cff ? 'FontFile3' : 'FontFile2'} ${file} 0 R >>`,
  );
  const widths = [0, ...glyphs].map((g) => num(font.advance(g) * scale)).join(' ');
  const cidFont = add(
    `<< /Type /Font /Subtype /${cff ? 'CIDFontType0' : 'CIDFontType2'} /BaseFont ${pdfName(base)} ` +
      `/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descriptor} 0 R /W [0 [${widths}]]${gidMap} >>`,
  );
  const toUnicode = add(await stream('', utf8(cmap(drawn.map((g) => g.text)))));
  // 9.7.6.1: a Type0 font over a CIDFontType0 is named with the CMap name appended.
  return add(
    `<< /Type /Font /Subtype /Type0 /BaseFont ${pdfName(cff ? `${base}-Identity-H` : base)} /Encoding /Identity-H ` +
      `/DescendantFonts [${cidFont} 0 R] /ToUnicode ${toUnicode} 0 R >>`,
  );
}

const hex4 = (n: number): string => n.toString(16).toUpperCase().padStart(4, '0');
const utf16 = (s: string): string => Array.from({ length: s.length }, (_, i) => hex4(s.charCodeAt(i))).join('');

/**
 * ToUnicode CMap for CIDs 1, 2, ... standing for `texts` in order. A `bfrange` covers consecutive CIDs over consecutive
 * single code points while neither the CID's nor the UTF-16's last byte wraps (9.10.3: a range increments the last
 * byte only); the rest are `bfchar`. At most 100 entries per block.
 */
function cmap(texts: readonly string[]): string {
  const single = (i: number): number => (Array.from(texts[i]!).length === 1 ? texts[i]!.codePointAt(0)! : -1);
  const ranges: string[] = [];
  const chars: string[] = [];
  for (let i = 0; i < texts.length; ) {
    let j = i;
    while (j + 1 < texts.length && single(j) >= 0 && single(j + 1) === single(j) + 1 && ((j + 2) & 0xff) !== 0 && (single(j + 1) & 0xff) !== 0) j++;
    if (j > i) ranges.push(`<${hex4(i + 1)}> <${hex4(j + 1)}> <${utf16(texts[i]!)}>`);
    else chars.push(`<${hex4(i + 1)}> <${utf16(texts[i]!)}>`);
    i = j + 1;
  }
  const blocks = (entries: string[], kind: string): string[] => {
    const out: string[] = [];
    for (let i = 0; i < entries.length; i += 100) {
      const block = entries.slice(i, i + 100);
      out.push(`${block.length} begin${kind}`, ...block, `end${kind}`);
    }
    return out;
  };
  return [
    '/CIDInit /ProcSet findresource begin',
    '12 dict begin',
    'begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /Adobe-Identity-UCS def',
    '/CMapType 2 def',
    '1 begincodespacerange',
    '<0000> <FFFF>',
    'endcodespacerange',
    ...blocks(ranges, 'bfrange'),
    ...blocks(chars, 'bfchar'),
    'endcmap',
    'CMapName currentdict /CMap defineresource pop',
    'end',
    'end',
  ].join('\n');
}

/**
 * Text operators for glyphs at `x` on the baseline `y`, stretched with `Tz` to `width`, as SVG `textLength` with
 * `lengthAdjust="spacingAndGlyphs"` stretches the line. The text matrix flips y back, since the page draws in scene px
 * with y down.
 */
export function showRun(font: Font, embedded: PdfFont, glyphs: readonly Glyph[], size: number, x: number, y: number, width: number): string {
  let advance = 0;
  let codes = '';
  for (const g of glyphs) {
    advance += font.advance(g.id);
    codes += hex4(embedded.cids.get(key(g))!);
  }
  const natural = (advance * size) / font.unitsPerEm;
  const scale = natural > 0 ? (100 * width) / natural : 100;
  if (!(Math.abs(scale) <= 1e9)) throw new RangeError(`toPdf: run ${JSON.stringify(glyphs.map((g) => g.text).join(''))} needs a horizontal scale (Tz) of ${scale}% to fill width ${width}`);
  return `/F${embedded.ref} ${num(size)} Tf ${num(scale)} Tz 1 0 0 -1 ${num(x)} ${num(y)} Tm <${codes}> Tj`;
}
