import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFont } from '../src/font.ts';
import { type Form, joiningForms, scriptTags, shapeRun } from '../src/gsub.ts';
import { toPdf } from '../src/pdf.ts';
import { layoutText } from '../src/text.ts';
import type { Scene } from '../src/scene.ts';
import { embedded, pages, readPdf, shown } from './pdf-read.ts';
import { testFont } from './test-font.ts';

const u16 = (...xs: number[]): number[] => xs.flatMap((x) => [(x >> 8) & 0xff, x & 0xff]);
const u32 = (x: number): number[] => [...u16(x >>> 16), ...u16(x & 0xffff)];
const tag = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));

/** A header and the blocks after it; `at(i)` is block i's offset from the header start. */
function table(head: (at: (i: number) => number) => number[], blocks: readonly number[][] = []): number[] {
  let o = head(() => 0).length;
  const starts = blocks.map((b) => ((o += b.length), o - b.length));
  return [...head((i) => starts[i]!), ...blocks.flat()];
}
const glyphCoverage = (...glyphs: number[]): number[] => u16(1, glyphs.length, ...glyphs);
const rangeCoverage = (first: number, last: number): number[] => u16(2, 1, first, last, 0);
const single = (coverage: number[], subs: number[]): number[] => table((at) => u16(2, at(0), subs.length, ...subs), [coverage]);
const lookup = (type: number, flag: number, sub: number[]): number[] => table((at) => u16(type, flag, 1, at(0)), [sub]);
const list = (items: number[][]): number[] => table((at) => u16(items.length, ...items.map((_, i) => at(i))), items);

// Mapped glyphs in code point order: 1 space, 2 alef, 3 beh, 4 lam, 5 fatha. Substitutes: 6 beh.init, 7 beh.medi,
// 8 beh.fina, 9 lam.init, 10 lam.medi, 11 lam.fina, 12 alef.fina, 13 lam-alef, 14 lam-alef.fina, 15 beh.isol.
const lookups = [
  lookup(1, 8, single(glyphCoverage(3), [15])), // isol
  lookup(1, 8, single(rangeCoverage(2, 4), [12, 8, 11])), // fina, coverage format 2
  lookup(1, 8, single(glyphCoverage(3, 4), [7, 10])), // medi
  // init, through an extension subtable
  lookup(7, 8, table((at) => [...u16(1, 1), ...u32(at(0))], [single(glyphCoverage(3, 4), [6, 9])])),
  // rlig: lam.init or lam.medi with alef.fina, skipping marks (flag 8)
  lookup(4, 8, table((at) => u16(1, at(0), 2, at(1), at(2)), [glyphCoverage(9, 10), list([u16(13, 2, 12)]), list([u16(14, 2, 12)])])),
];
const features = ['isol', 'fina', 'medi', 'init', 'rlig'];
const GSUB = table((at) => u16(1, 0, at(0), at(1), at(2)), [
  table((at) => [...u16(1), ...tag('arab'), ...u16(at(0))], [table((at) => u16(at(0), 0), [u16(0, 0xffff, 5, 0, 1, 2, 3, 4)])]),
  table((at) => [...u16(features.length), ...features.flatMap((f, i) => [...tag(f), ...u16(at(i))])], features.map((_, i) => u16(0, 1, i))),
  list(lookups),
]);
// GDEF glyph classes: fatha (5) is a mark.
const GDEF = table((at) => u16(1, 0, at(0), 0, 0, 0), [u16(1, 5, 1, 3)]);

const FATHA = String.fromCodePoint(0x64e);
const widths = { ' ': 250, 'ا': 300, 'ب': 500, 'ل': 400, [FATHA]: 0 };
const font = readFont(testFont({ widths, unmapped: [510, 520, 530, 410, 420, 430, 310, 600, 610, 540], tables: { GSUB, GDEF }, name: 'TestArabic' }));
const plain = readFont(testFont({ widths, name: 'TestArabicPlain' }));

const cps = (s: string): number[] => Array.from(s, (c) => c.codePointAt(0)!);
const shape = (s: string): ([number, string] | null)[] =>
  shapeRun(font, 'arab', cps(s), joiningForms(cps(s))).map((g) => (g ? [g.id, g.text] : null));

test('joining forms follow the Joining_Type rules in logical order', () => {
  const forms = (s: string): (Form | null)[] => joiningForms(cps(s));
  assert.deepEqual(forms('ببب'), ['init', 'medi', 'fina']);
  assert.deepEqual(forms('ب'), ['isol']);
  assert.deepEqual(forms('اب'), ['isol', 'isol'], 'alef joins only to the preceding letter');
  assert.deepEqual(forms('با'), ['init', 'fina']);
  assert.deepEqual(forms(`ب${FATHA}ب`), ['init', null, 'fina'], 'a transparent mark does not break the join (R1)');
  assert.deepEqual(forms('ـبـ'), [null, 'medi', null], 'tatweel causes joining on both sides');
  assert.deepEqual(forms(`ب${String.fromCodePoint(0x200c)}ب`), ['isol', null, 'isol'], 'ZWNJ breaks the join');
  assert.deepEqual(forms(`ب${String.fromCodePoint(0x200d)}`), ['init', null], 'ZWJ causes joining');
  assert.deepEqual(forms('ب 1 ب'), ['isol', null, null, null, 'isol']);
  assert.deepEqual(scriptTags(cps(`ب${FATHA}1ܐ`)), ['arab', 'arab', null, 'syrc'], 'a mark takes the script before it');
});

test('joining forms come from the font GSUB', () => {
  assert.deepEqual(shape('ببب'), [[6, 'ب'], [7, 'ب'], [8, 'ب']]);
  assert.deepEqual(shape('ب'), [[15, 'ب']], 'isol');
  assert.deepEqual(shape('با'), [[6, 'ب'], [12, 'ا']]);
  assert.deepEqual(shape(`ب${FATHA}ب`), [[6, 'ب'], [5, FATHA], [8, 'ب']]);
  assert.deepEqual(shapeRun(plain, 'arab', cps('ببب'), joiningForms(cps('ببب'))).map((g) => g?.id), [3, 3, 3], 'no GSUB: nominal glyphs');
  assert.deepEqual(shapeRun(font, 'syrc', cps('ب'), ['isol']).map((g) => g?.id), [3], 'a script the font lacks and no DFLT: nominal');
});

test('lam-alef uses the font ligature', () => {
  assert.deepEqual(shape('لا'), [[13, 'لا'], null]);
  assert.deepEqual(shape('بلا'), [[6, 'ب'], [14, 'لا'], null], 'medial lam takes the final ligature');
  assert.deepEqual(shape(`ل${FATHA}ا`), [[13, 'لا'], [5, FATHA], null], 'the lookup skips the mark between lam and alef');
  assert.deepEqual(shape('ال'), [[2, 'ا'], [4, 'ل']], 'alef then lam: no ligature, both isolated');
});

test('layoutText measures joining letters with the glyphs GSUB gives them', () => {
  const [line] = layoutText('بلا ب', [font], { size: 20 }).lines;
  assert.equal(line!.width, ((510 + 610 + 0 + 250 + 540) * 20) / 1000, 'beh.init, lam-alef.fina, the alef it took, space, beh.isol');
  assert.equal(layoutText('بلا ب', [plain], { size: 20 }).lines[0]!.width, ((500 + 400 + 300 + 250 + 500) * 20) / 1000, 'no GSUB: nominal advances');
  // Lam-alef is 600 as a ligature and 400 + 300 as letters: 14.5 px or 16.5 px for the two words.
  const wrap = (f: typeof font) => layoutText('لا لا', [f], { size: 10, maxWidth: 15 }).lines.map((l) => l.text);
  assert.deepEqual([wrap(font), wrap(plain)], [['لا لا'], ['لا', 'لا']], 'lines break by the joined widths');
});

test('an RTL page draws the joined glyphs in visual order and reads them back as the text', async () => {
  const { text, width, runs } = layoutText('بلا ب', [font], { size: 20 }).lines[0]!;
  const scene: Scene = {
    width: 300, height: 100, direction: 'rtl', lang: 'ar', title: 't', fonts: [font], missing: [],
    bands: { rows: [], columns: [] }, repeat: { top: 0, start: 0 },
    items: [{ kind: 'text', x: 280, y: 40, text, size: 20, weight: 400, fill: '#000000', anchor: 'start', width, runs }],
  };
  const pdf = readPdf(await toPdf([scene]));
  const page = pages(pdf)[0]!;
  const runsShown = shown(pdf, page);
  const type0 = embedded(pdf, runsShown[0]!.font);
  assert.deepEqual(runsShown.flatMap((r) => r.cids.map((cid) => type0.toUnicode.get(cid))), ['ب', ' ', 'لا', 'ب']);
  const w = (type0.cidFont.get('W') as [number, number[]])[1];
  assert.deepEqual(runsShown.flatMap((r) => r.cids.map((cid) => w[cid])), [540, 250, 610, 510], 'beh.isol, space, lam-alef.fina, beh.init');
  // layoutText measured the joined glyphs, so they fill the scene width unscaled.
  assert.deepEqual(runsShown.map((r) => r.scale), [100]);
});
