import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Font, layoutText, OutputError, paginate, readFont, type Scene, type SceneItem, type SceneText, toPdf } from '@flowact/export';
import { content, dict, embedded, pages, readPdf, shown, streamData, type PdfDict, type PdfFile, type PdfName, type PdfRef } from './pdf-read.ts';
import { cs, readCff, testCff, withCff } from './test-cff.ts';
import { testFont } from './test-font.ts';
import { glyfTestFont } from './test-glyf.ts';

const scene = (items: SceneItem[], fonts: readonly Font[], over: Partial<Scene> = {}): Scene => ({
  width: 400, height: 300, direction: 'ltr', lang: 'ko-KR', title: 'text', items, fonts,
  bands: { rows: [], columns: [] }, repeat: { top: 0, start: 0 }, missing: [], ...over,
});

/** A one-line scene text laid out by `layoutText`, so runs and widths are what a scene function would give. */
function line(text: string, fonts: readonly Font[], x: number, y: number, over: Partial<SceneText> = {}): SceneText {
  const { text: laid, width, runs } = layoutText(text, fonts, { size: 12 }).lines[0]!;
  return { kind: 'text', x, y, text: laid, size: 12, weight: 400, fill: '#202020', anchor: 'start', width, runs, ...over };
}

const name = (v: unknown): string => (v as PdfName).name;

/** The text each page shows, read back through the ToUnicode CMaps. */
function pageTexts(pdf: PdfFile): string[] {
  return pages(pdf).map((page) => shown(pdf, page).map((r) => r.cids.map((cid) => embedded(pdf, r.font).toUnicode.get(cid)).join('')).join('|'));
}

/** CIDToGIDMap entries, CID order. */
const gidMap = (pdf: PdfFile, cidFont: PdfDict): number[] => {
  const map = streamData(pdf, cidFont.get('CIDToGIDMap'));
  return Array.from({ length: map.length / 2 }, (_, i) => (map[2 * i]! << 8) | map[2 * i + 1]!);
};

const square = (x: number): [number, number][] => [[x, 0], [x + 400, 0], [x + 400, 700], [x, 700]];
// Advances differ per glyph so a subset glyph can be told apart by its hmtx width.
const glyf = readFont(glyfTestFont([
  { advance: 500, contours: [square(50)] },
  { char: 'A', advance: 600, contours: [square(10)] },
  { char: 'B', advance: 610, contours: [square(20)] },
  { char: 'C', advance: 620, contours: [square(30)] },
  { char: '\uAC00', advance: 1000, contours: [square(40)] },
  { char: '\uB098', advance: 990, contours: [square(60)] },
  { char: ' ', advance: 250 },
]));

// CFF font: glyph i (A..E, then U+00A0 sharing nothing) draws a line i units long, so charstrings tell glyphs apart.
const cffChars = { ' ': 250, A: 600, B: 610, C: 620, '\uAC00': 1000 };
const cff = readFont(withCff(testFont({ widths: cffChars, outline: 'cff', name: 'TestCFF' }),
  [testCff({ charStrings: Array.from({ length: 6 }, (_, i) => cs(i, i, 'rlineto', 'endchar')) })]));

test('embedded subset fonts hold exactly the glyphs written', async () => {
  const pdf = readPdf(await toPdf([scene([line('BA \uAC00', [glyf], 10, 40)], [glyf]), scene([line('AC', [cff], 10, 80)], [cff])]));
  const refs = pages(pdf).flatMap((p) => shown(pdf, p).map((r) => r.font));
  assert.equal(refs.length, 2, 'one Type0 font per font');

  const tt = embedded(pdf, refs[0]!);
  assert.equal(name(tt.type0.get('Encoding')), 'Identity-H');
  assert.equal(name(tt.cidFont.get('Subtype')), 'CIDFontType2');
  assert.match(name(tt.cidFont.get('BaseFont')), /^[A-Z]{6}\+Font$/, 'subset tag on a font without a PostScript name');
  const program = readFont(streamData(pdf, tt.descriptor.get('FontFile2')));
  assert.equal(program.glyphCount, 5, '.notdef, space, A, B and U+AC00: C and U+B098 are left out');
  const map = gidMap(pdf, tt.cidFont);
  const w = (tt.cidFont.get('W') as [number, number[]])[1];
  // CIDs follow code point order: 1 space, 2 A, 3 B, 4 U+AC00.
  assert.deepEqual(w, [500, 250, 600, 610, 1000], 'W holds hmtx widths per CID');
  assert.deepEqual(map.map((g) => program.advance(g)), w, 'CIDToGIDMap points each CID at the subset glyph of that width');
  const ps = embedded(pdf, refs[1]!);
  assert.equal(name(ps.cidFont.get('Subtype')), 'CIDFontType0');
  assert.match(name(ps.cidFont.get('BaseFont')), /^[A-Z]{6}\+TestCFF$/);
  assert.equal(name(ps.type0.get('BaseFont')), `${name(ps.cidFont.get('BaseFont'))}-Identity-H`);
  assert.equal(ps.cidFont.get('CIDToGIDMap'), undefined, 'CID is the subset glyph id');
  const file = dict(pdf, ps.descriptor.get('FontFile3'));
  assert.equal(name(file.get('Subtype')), 'CIDFontType0C');
  // cff glyph ids by code point: 1 space, 2 A, 3 B, 4 C, 5 U+AC00; glyph i draws an i-unit line.
  assert.deepEqual(readCff(streamData(pdf, ps.descriptor.get('FontFile3'))).charStrings, [0, 2, 4].map((i) => cs(i, i, 'rlineto', 'endchar')));
  assert.deepEqual((ps.cidFont.get('W') as [number, number[]])[1], [500, 600, 620]);
});

test('toPdf leaves the Font bytes unchanged and writes the same bytes twice', async () => {
  // readFileSync gives a Buffer, whose slice() is a view of the caller's bytes, not a copy.
  const fonts = [readFont(Buffer.from(glyf.bytes)), readFont(Buffer.from(cff.bytes))];
  const before = fonts.map((f) => Buffer.from(f.bytes));
  const doc = [scene([line('AB', [fonts[0]!], 10, 40), line('AC', [fonts[1]!], 10, 80)], fonts)];
  const first = await toPdf(doc);
  assert.deepEqual(fonts.map((f) => Buffer.from(f.bytes)), before, 'font bytes as read');
  assert.deepEqual(await toPdf(doc), first, "second call writes the first call's bytes");
});

const u16 = (...xs: number[]): number[] => xs.flatMap((x) => [(x >> 8) & 0xff, x & 0xff]);
const u32 = (...xs: number[]): number[] => xs.flatMap((x) => [...u16(x >>> 16), ...u16(x & 0xffff)]);
/** Format 12 `cmap` from [first, last, glyph] groups. */
const cmap12 = (groups: readonly (readonly [number, number, number])[]): number[] =>
  [...u16(0, 1, 3, 10), ...u32(12), ...u16(12, 0), ...u32(16 + 12 * groups.length, 0, groups.length), ...groups.flatMap((g) => u32(...g))];
// Glyph ids by code point: 1 space, 2 A, 3 B, 4 C, 5 U+AC00, 6 U+1F600. U+00A0 shares the space glyph.
const sharedWidths = { ' ': 250, A: 600, B: 610, C: 620, '\uAC00': 1000, '\u{1f600}': 1200 };
const sharedCmap = cmap12([[0x20, 0x20, 1], [0x41, 0x43, 2], [0xa0, 0xa0, 1], [0xac00, 0xac00, 5], [0x1f600, 0x1f600, 6]]);

test('ToUnicode maps every glyph back to its text', async () => {
  const text = 'A B C \u{1f600}\uAC00';
  const shared = readFont(testFont({ widths: sharedWidths, cmapTable: sharedCmap }));
  const sharedCff = readFont(withCff(testFont({ widths: sharedWidths, cmapTable: sharedCmap, outline: 'cff' }),
    [testCff({ charStrings: Array.from({ length: 7 }, (_, i) => cs(i, i, 'rlineto', 'endchar')) })]));
  // 320 consecutive code points from U+00C0: CIDs pass 0x00FF and the UTF-16 last byte wraps at U+0100 and U+0200.
  const latin = String.fromCodePoint(...Array.from({ length: 320 }, (_, i) => 0xc0 + i));
  const wide = readFont(testFont({ widths: Object.fromEntries([...latin].map((c) => [c, 500])) }));
  const pdf = readPdf(await toPdf([
    scene([line(text, [shared], 10, 40)], [shared]),
    scene([line(text, [sharedCff], 10, 40)], [sharedCff]),
    scene([line(latin, [wide], 10, 40)], [wide]),
  ]));
  assert.deepEqual(pageTexts(pdf), [text, text, latin]);

  for (const [i, page] of pages(pdf).slice(0, 2).entries()) {
    const [run] = shown(pdf, page);
    const font = embedded(pdf, run!.font);
    const space = run!.cids[1]!, nbsp = run!.cids[3]!;
    assert.notEqual(space, nbsp, 'U+0020 and U+00A0 get a CID each');
    if (i === 0) {
      const map = gidMap(pdf, font.cidFont);
      assert.equal(map[space], map[nbsp], 'both CIDs draw the one glyph');
    } else {
      const strings = readCff(streamData(pdf, font.descriptor.get('FontFile3'))).charStrings;
      assert.deepEqual(strings[space], strings[nbsp], 'the CFF subset copies the shared glyph');
    }
    const cmap = Buffer.from(streamData(pdf, font.type0.get('ToUnicode'))).toString('latin1');
    assert.match(cmap, /<0002> <0004> <0041>/, 'A to C is one bfrange');
    assert.match(cmap, /<0007> <D83DDE00>/, 'U+1F600 as a surrogate pair');
  }
});

/** The `OutputError` `toPdf` rejects with; a rejection is the only result, so no bytes come out. */
async function refusal(pages: Scene[]): Promise<OutputError> {
  let error: unknown;
  await assert.rejects(async () => {
    try {
      await toPdf(pages);
    } catch (e) {
      error = e;
      throw e;
    }
  });
  assert.ok(error instanceof OutputError);
  return error;
}

const hebrew = readFont(testFont({ widths: { ' ': 250, '(': 300, ')': 310, '1': 400, '2': 410, A: 600, B: 610, 'א': 500, 'ב': 510, 'ג': 520 }, name: 'TestHebrew' }));

/** The glyphs a page draws, left to right: the text each CID stands for and the `W` width of the glyph drawn. */
function drawn(pdf: PdfFile, page: PdfDict): [string, number][] {
  return shown(pdf, page).flatMap((r) => {
    const font = embedded(pdf, r.font);
    const w = (font.cidFont.get('W') as [number, number[]])[1];
    return r.cids.map((cid): [string, number] => [font.toUnicode.get(cid)!, w[cid]!]);
  });
}

test('a Hebrew line on a right-to-left page draws in visual order with mirrored brackets', async () => {
  const t = line('אב (12) ג', [hebrew], 380, 40);
  const pdf = readPdf(await toPdf([scene([t], [hebrew], { direction: 'rtl' })]));
  const page = pages(pdf)[0]!;
  assert.deepEqual(drawn(pdf, page), [['ג', 520], [' ', 250], [')', 300], ['1', 400], ['2', 410], ['(', 310], [' ', 250], ['ב', 510], ['א', 500]],
    'letters reversed, digits left to right, each bracket keeps its text and draws the glyph of its mirror');
  // Width 3450 units at 12 px is 41.4: anchor start is the right end on a right-to-left page.
  assert.deepEqual(shown(pdf, page).map((r) => [r.x, r.scale]), [[338.6, 100]]);
});

test('a left-to-right page reorders only its right-to-left run and keeps its anchors', async () => {
  const pdf = readPdf(await toPdf([scene([line('AB אב 12', [hebrew], 20, 40), line('AB', [hebrew], 380, 80, { anchor: 'end' })], [hebrew])]));
  const page = pages(pdf)[0]!;
  assert.deepEqual(drawn(pdf, page).map(([text]) => text).join(''), 'AB 12 בא' + 'AB');
  assert.deepEqual(shown(pdf, page).map((r) => r.x), [20, 380 - 14.52]);
});

test('each line takes its paragraph direction from its first strong letter, the page direction without one', async () => {
  const lines = (texts: string[]): SceneText[] => texts.map((s, i) => line(s, [hebrew], 380, 40 + i * 30));
  const text = async (texts: string[], direction: Scene['direction']): Promise<string[]> => {
    const pdf = readPdf(await toPdf(lines(texts).map((t) => scene([t], [hebrew], { direction }))));
    return pages(pdf).map((page) => drawn(pdf, page).map(([s]) => s).join(''));
  };
  assert.deepEqual(await text(['12 AB', 'א 12 B', '(12)'], 'rtl'), ['12 AB', 'B 12 א', ')12('], 'a right-to-left page draws a digit-led Latin line left to right and a line without letters right to left');
  assert.deepEqual(await text(['12 אב', 'A 12 ב', '(12)'], 'ltr'), ['בא 12', 'A 12 ב', '(12)'], 'a left-to-right page draws a digit-led Hebrew line right to left');
});

const arabic = readFont(testFont({ widths: { ' ': 250, '1': 400, 'ء': 450, 'ا': 300, 'ب': 500, 'ح': 520, 'ر': 380, 'م': 480 }, name: 'TestArabic' }));

test('lines whose joining letters the font has no joining forms for are refused', async () => {
  // The font has no GSUB. A letter standing alone (ب, and ا after the non-joining ء) draws its nominal glyph.
  const at = (text: string): SceneText => line(text, [arabic], 380, 40);
  const error = await refusal([
    scene([at('ب 1'), at('ءا')], [arabic], { direction: 'rtl' }),
    scene([at('שלום abc'), { kind: 'clip', x: 0, y: 0, width: 50, height: 50, items: [at('x')] }, { kind: 'group', role: 'cell', items: [at('مرحبا 1')] }], [arabic]),
  ]);
  assert.equal(error.code, 'rtl-text');
  assert.deepEqual(error.lines, [{ page: 1, line: 2, text: 'مرحبا 1', codePoints: [0x645, 0x631, 0x62d, 0x628, 0x627] }]);
  const pdf = readPdf(await toPdf([scene([at('ب 1'), at('ءا')], [arabic], { direction: 'rtl' })]));
  assert.deepEqual(drawn(pdf, pages(pdf)[0]!).map(([text]) => text).join(''), '1 ب' + 'اء');
});

test('characters the left-to-right writer refused now write', async () => {
  // Common-script strong right-to-left characters, a neutral inside a default right-to-left block, a bidi control, Arabic-Indic digits.
  for (const cp of [0x605, 0x6dd, 0x8e2, 0x1ec71, 0x1ed01, 0xfeff, 0x202e, 0x661]) {
    const t = line(`AB ${String.fromCodePoint(cp)} 12`, [hebrew], 20, 40);
    const pdf = readPdf(await toPdf([scene([t], [hebrew])]));
    assert.equal(drawn(pdf, pages(pdf)[0]!).length, 6, `U+${cp.toString(16)}: the five characters the font has, laid out`);
  }
});

// An older engine's Script data misses the newer RTL letters, which the five default RTL ranges still catch.
const olderEngine = Number(process.versions.unicode) < 18 && `engine Unicode ${process.versions.unicode} is older than 18.0`;
test('the engine Unicode version is the one the output design names', { skip: olderEngine }, () => {
  assert.equal(process.versions.unicode, '18.0', 'a new engine: recount the RTL script and bidi ranges');
});

test('a Latin and Hangul LTR page writes', async () => {
  // U+00B7 (Script_Extensions holds Avestan) and a combining diaeresis (Hebrew, Syriac) stay on an LTR page.
  const lines = [
    line('AB \uAC00\uB098', [glyf], 20, 30),
    line('CA', [glyf], 200, 60, { anchor: 'middle' }),
    line('\uB098\uAC00', [glyf], 380, 90, { anchor: 'end', fill: 'rgba(255, 0, 0, 0.5)' }),
    line('A·B', [glyf], 20, 120),
    line('Bü', [glyf], 20, 150),
  ];
  const stretched = { ...lines[0]!, y: 180, width: 2 * lines[0]!.width, runs: lines[0]!.runs.map((r) => ({ ...r, width: 2 * r.width })) };
  const page = scene([...lines, stretched], [glyf]);
  const bytes = await toPdf([page]);
  assert.deepEqual(bytes, await toPdf([page]), 'the same page gives the same bytes');
  const pdf = readPdf(bytes);
  assert.deepEqual(pageTexts(pdf), ['AB \uAC00\uB098|CA|\uB098\uAC00|A|B|B|AB \uAC00\uB098']);

  // Widths at 12 px: A 7.2, B 7.32, C 7.44, space 3, U+AC00 12, U+B098 11.88, .notdef 6.
  assert.deepEqual(shown(pdf, pages(pdf)[0]!).map((r) => [r.x, r.y, r.scale]), [
    [20, 30, 100],
    [200 - 14.64 / 2, 60, 100],
    [380 - 23.88, 90, 100],
    [20, 120, 100],
    [20 + 7.2 + 6, 120, 100],
    [20, 150, 100],
    [20, 180, 200],
  ], 'anchors place the line, a missing glyph keeps its advance blank, Tz stretches to the scene width');
  assert.match(content(pdf, pages(pdf)[0]!), /\/A\d+ gs\n1 0 0 rg BT\n/, 'fill colour and alpha');
  assert.equal(dict(pdf, dict(pdf, pages(pdf)[0]!.get('Resources')).get('Font')).size, 1);

  const paged = await toPdf(paginate(page, { size: 'A4' }));
  assert.deepEqual(pageTexts(readPdf(paged)), ['AB \uAC00\uB098|CA|\uB098\uAC00|A|B|B|AB \uAC00\uB098'], 'paginate keeps the font list');
});

test('a run naming a font the page lacks is a RangeError', async () => {
  await assert.rejects(toPdf([scene([line('A', [glyf], 0, 20)], [])]), RangeError);
});

test('a run stretched past the Tz range names the scale, not a coordinate', async () => {
  const tiny = line('A', [glyf], 0, 20, { size: 0.0004 });
  const stretched = { ...tiny, width: 1e5, runs: tiny.runs.map((r) => ({ ...r, width: 1e5 })) };
  await assert.rejects(toPdf([scene([stretched], [glyf])]), (e: unknown) => {
    assert.ok(e instanceof RangeError);
    assert.match(e.message, /horizontal scale \(Tz\)/);
    assert.doesNotMatch(e.message, /coordinate/);
    return true;
  });
});
