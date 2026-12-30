import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutText, OutputError, readFont } from '@flowact/export';
import { lineBreaks } from '../src/text.ts';
import { testCollection, testFont } from './test-font.ts';

const latin = readFont(testFont({
  widths: { ' ': 250, a: 500, b: 520, c: 540, x: 600, y: 600, z: 600, '-': 300, '\u00a0': 250, e: 480, '\u0301': 0, '\u2026': 900 },
  notdef: 700,
  name: 'TestLatin',
}));
const hangul = readFont(testFont({ widths: { a: 1000, '\uD55C': 1000, '\uAE00': 980 }, unitsPerEm: 2048, cmap: 12 }));

const px = (units: number, size: number, em = 1000): number => (units * size) / em;

test('widths come from the hmtx of the test font', () => {
  assert.equal(latin.name, 'TestLatin');
  assert.equal(latin.outline, 'glyf');
  assert.deepEqual([..."abc"].map((c) => latin.advance(latin.glyph(c.codePointAt(0)!))), [500, 520, 540]);
  const mono = readFont(testFont({ widths: { x: 600, y: 600, z: 600 }, notdef: 400 }));
  assert.deepEqual([...'xyz'].map((c) => mono.advance(mono.glyph(c.codePointAt(0)!))), [600, 600, 600], 'glyphs past numberOfHMetrics take the last advance');
  const layout = layoutText('ab cz', [latin], { size: 10 });
  assert.equal(layout.lines.length, 1);
  assert.equal(layout.lines[0]!.width, px(500 + 520 + 250 + 540 + 600, 10));
  assert.deepEqual(layout.lines[0]!.runs, [{ font: 0, text: 'ab cz', width: layout.lines[0]!.width }]);
  assert.equal(layoutText('\uD55C\uAE00', [hangul], { size: 16 }).lines[0]!.width, px(1000 + 980, 16, 2048), 'format 12 cmap and unitsPerEm 2048');
});

test('a font picks the first font in the list that has each character', () => {
  const { lines } = layoutText('a\uD55Cb', [hangul, latin], { size: 10 });
  assert.deepEqual(lines[0]!.runs.map((r) => [r.font, r.text]), [[0, 'a\uD55C'], [1, 'b']]);
  assert.equal(lines[0]!.runs[0]!.width, px(1000, 10, 2048) * 2);
});

test('a TrueType Collection face is chosen by index', () => {
  const ttc = testCollection([
    { widths: { a: 500 }, name: 'Face0' },
    { widths: { a: 800, b: 300 }, name: 'Face1', outline: 'cff' },
  ]);
  const face0 = readFont(ttc), face1 = readFont(ttc, { face: 1 });
  assert.deepEqual([face0.name, face0.outline, face0.face], ['Face0', 'glyf', 0]);
  assert.deepEqual([face1.name, face1.outline, face1.face], ['Face1', 'cff', 1]);
  assert.equal(layoutText('ab', [face0], { size: 10 }).lines[0]!.width, px(500 + 500, 10), 'b is missing in face 0: notdef width');
  assert.equal(layoutText('ab', [face1], { size: 10 }).lines[0]!.width, px(800 + 300, 10));
  assert.throws(() => readFont(ttc, { face: 2 }), (e) => e instanceof OutputError && e.code === 'font-format' && /face 2/.test(e.message));
  assert.throws(() => readFont(testFont({ widths: { a: 1 } }), { face: 1 }), OutputError);
});

test('missing glyphs are listed and drawn as blanks', () => {
  const { lines, missing } = layoutText('a€\uD55C€\u00a4€', [latin, hangul], { size: 10 });
  assert.deepEqual(lines[0]!.runs, [
    { font: 0, text: 'a', width: px(500, 10) },
    { font: null, text: '€', width: px(700, 10) },
    { font: 1, text: '\uD55C', width: px(1000, 10, 2048) },
    { font: null, text: '€\u00a4€', width: px(700 * 3, 10) },
  ], "a blank as wide as the first font's .notdef");
  assert.deepEqual(missing, [
    { char: '€', codePoint: 0x20ac, line: 0 },
    { char: '\u00a4', codePoint: 0xa4, line: 0 },
  ]);
  const wrapped = layoutText('a € b €', [latin], { size: 10, maxWidth: px(1500, 10) });
  assert.deepEqual(wrapped.lines.map((l) => l.text), ['a €', 'b €']);
  assert.deepEqual(wrapped.missing.map((m) => m.line), [0, 1], 'listed once per line it appears on');
});

test('lines break at UAX #14 opportunities, and inside a too-wide part at grapheme boundaries', () => {
  const size = 10, wrap = (text: string, units: number) => layoutText(text, [latin], { size, maxWidth: px(units, size) }).lines.map((l) => l.text);
  assert.deepEqual(wrap('ab ab ab', 2300), ['ab ab', 'ab'], 'greedy fill, the space at the break dropped');
  assert.deepEqual(wrap('ab-ab-ab', 2500), ['ab-', 'ab-ab'], 'a break after a hyphen, none before it');
  assert.deepEqual(wrap('ab\u00a0ab ab', 2300), ['ab\u00a0ab', 'ab'], 'no break at a no-break space');
  assert.deepEqual(wrap('ab\u00a0ab\u00a0ab', 2300), ['ab\u00a0ab', '\u00a0ab']);
  assert.deepEqual(wrap('e\u0301e\u0301e\u0301', 1000), ['e\u0301e\u0301', 'e\u0301'], 'a combining mark stays with its base');
  assert.deepEqual(wrap('a  b\tc', 0), ['a', 'b', 'c'], 'every space run is a break, a too-wide grapheme gets its own line');
  assert.deepEqual(wrap('a -b', 2300), ['a -b'], 'a word-initial hyphen keeps its word');
  assert.deepEqual(wrap('a -b', 1000), ['a', '-b']);
  assert.deepEqual(wrap('', 1000), ['']);
  const lines = layoutText('ab ab', [latin], { size, maxWidth: px(1500, size) }).lines;
  assert.deepEqual(lines.map((l) => l.width), [px(1020, size), px(1020, size)], 'a line is as wide as its kept characters');
});

/** The text cut at every UAX #14 break opportunity. */
const parts = (text: string): string[] => {
  const cps = Array.from(text), breaks = lineBreaks(cps.map((c) => c.codePointAt(0)!)), out: string[] = [];
  cps.forEach((c, i) => (i && breaks[i] ? out.push(c) : out.length ? (out[out.length - 1] += c) : out.push(c)));
  return out;
};

test('Hangul, Latin, digits and punctuation break where UAX #14 allows', () => {
  assert.deepEqual(parts('\uC77C\uC815 2026-12-17(\uBAA9), \uB9C8\uAC10 50%\uAE4C\uC9C0; e.g. 3.5\uC77C!'), ['\uC77C', '\uC815 ', '2026-12-17(\uBAA9), ', '\uB9C8', '\uAC10 ', '50%', '\uAE4C', '\uC9C0; ', 'e.g. ', '3.5', '\uC77C!'],
    'between Hangul syllables and after spaces; never inside a number, before closing punctuation, a comma or a percent sign');
  assert.deepEqual(parts('well-known ab -12 x (y) [a]b'), ['well-', 'known ', 'ab ', '-12 ', 'x ', '(y) ', '[a]b']);
  assert.deepEqual(parts('“\uC778\uC6A9” \uB05D.'), ['“\uC778', '\uC6A9” ', '\uB05D.'], 'no break after an opening quote or before a closing one');
  const size = 16, wrap = (text: string, units: number) => layoutText(text, [hangul], { size, maxWidth: px(units, size, 2048) }).lines.map((l) => l.text);
  assert.deepEqual(wrap('\uD55C\uAE00 \uD55C\uAE00\uD55C\uAE00', 1000 + 980 + 500 + 1000 + 980), ['\uD55C\uAE00 \uD55C\uAE00', '\uD55C\uAE00'], 'a Hangul word breaks between syllables to fill the line');
});

test('text past maxLines is cut at a grapheme with an ellipsis', () => {
  const size = 10, maxWidth = px(2200, size);
  const one = layoutText('ab ab ab', [latin], { size, maxWidth, maxLines: 1 });
  assert.equal(one.ellipsis, true);
  assert.deepEqual(one.lines.map((l) => l.text), ['ab\u2026'], 'the space before the cut is dropped');
  assert.ok(one.lines[0]!.width <= maxWidth);
  const two = layoutText('ab ab ab xyzxyz', [latin], { size, maxWidth: px(3000, size), maxLines: 2 });
  assert.deepEqual(two.lines.map((l) => l.text), ['ab ab', 'ab x\u2026'], 'the last line takes the rest of the text, not its wrapped line');
  const fits = layoutText('ab ab', [latin], { size, maxWidth: px(2300, size), maxLines: 1 });
  assert.deepEqual([fits.ellipsis, fits.lines[0]!.text], [false, 'ab ab']);
  const dots = layoutText('aaaa aaaa', [hangul, latin], { size, maxWidth: px(4096, size, 2048), maxLines: 1 });
  assert.equal(dots.lines[0]!.text.endsWith('...'), true, 'three periods when the first font has no U+2026');
  assert.throws(() => layoutText('a', [latin], { size, maxLines: 0 }), RangeError);
  assert.throws(() => layoutText('a', [], { size }), RangeError);
});

test('readFont refuses formats it does not measure', () => {
  const font = testFont({ widths: { a: 500 } });
  const retag = (bytes: Uint8Array, at: number, tag: string) => {
    const copy = bytes.slice();
    copy.set([...tag].map((c) => c.charCodeAt(0)), at);
    return copy;
  };
  const tagOffset = (bytes: Uint8Array, tag: string): number => {
    for (let r = 12; ; r += 16) if (String.fromCharCode(...bytes.subarray(r, r + 4)) === tag) return r;
  };
  const cases: [string, Uint8Array, RegExp][] = [
    ['WOFF', retag(font, 0, 'wOFF'), /WOFF/],
    ['WOFF2', retag(font, 0, 'wOF2'), /WOFF/],
    ['CFF2', retag(retag(font, 0, 'OTTO'), tagOffset(font, 'glyf'), 'CFF2'), /CFF2/],
    ['bitmap only', retag(font, tagOffset(font, 'glyf'), 'EBDT'), /neither glyf nor CFF/],
    ['not a font', new TextEncoder().encode('%PDF-1.7 not a font'), /not an OpenType/],
    ['truncated', font.subarray(0, 40), /outside the font|truncated/],
  ];
  for (const [label, bytes, message] of cases) {
    assert.throws(() => readFont(bytes), (e) => e instanceof OutputError && e.code === 'font-format' && message.test(e.message), label);
  }
});

test('readFont refuses a malformed cmap whether a table follows it or it ends the file', () => {
  const u16 = (...xs: number[]) => xs.flatMap((x) => [(x >> 8) & 0xff, x & 0xff]);
  const u32 = (...xs: number[]) => xs.flatMap((x) => [...u16(x >>> 16), ...u16(x & 0xffff)]);
  const atEnd = (font: Uint8Array): Uint8Array => {
    const v = new DataView(font.buffer, font.byteOffset, font.byteLength);
    let r = 12;
    while (String.fromCharCode(...font.subarray(r, r + 4)) !== 'cmap') r += 16;
    const cmap = font.subarray(v.getUint32(r + 8), v.getUint32(r + 8) + v.getUint32(r + 12));
    const out = new Uint8Array(font.length + cmap.length);
    out.set(font);
    out.set(cmap, font.length);
    new DataView(out.buffer).setUint32(r + 8, font.length);
    return out;
  };
  const widths = { ' ': 250, a: 500, b: 520 };
  const moved = readFont(atEnd(testFont({ widths })));
  assert.equal(layoutText('ab a', [moved], { size: 10 }).lines[0]!.width, px(500 + 520 + 250 + 500, 10), 'a valid cmap at the end of the file reads');
  const unicode = (encoding: number) => [...u16(0, 1, 3, encoding), ...u32(12)];
  const cases: [string, number[]][] = [
    ['format 12 header cut after 8 bytes', [...unicode(10), ...u16(12, 0), ...u32(100)]],
    ['format 12 header cut after 12 bytes', [...unicode(10), ...u16(12, 0), ...u32(100, 0)]],
    ['format 12 groups past the subtable length', [...unicode(10), ...u16(12, 0), ...u32(28, 0, 2), ...u32(0x61, 0x62, 1), ...new Array(12).fill(0)]],
    ['format 4 with no segment', [...unicode(1), ...u16(4, 16, 0, 0, 0, 0, 0, 0)]],
    ['format 4 with an odd segCountX2', [...unicode(1), ...u16(4, 40, 0, 3, 0, 0, 0), ...new Array(26).fill(0xff)]],
    ['format 4 arrays past the subtable length', [...unicode(1), ...u16(4, 16, 0, 2, 2, 0, 0, 0xffff, 0, 0xffff, 1, 0)]],
  ];
  for (const [label, cmapTable] of cases) {
    const followed = testFont({ widths, cmapTable });
    for (const [where, bytes] of [['followed by head', followed], ['at the end of the file', atEnd(followed)]] as const) {
      assert.throws(() => readFont(bytes), (e) => e instanceof OutputError && e.code === 'font-format', `${label}, ${where}`);
    }
  }
});

test('maxLines is a positive integer or Infinity', () => {
  for (const maxLines of [0, -1, 1.5, NaN]) {
    assert.throws(() => layoutText('ab ab ab', [latin], { size: 10, maxWidth: 12, maxLines }), RangeError, String(maxLines));
  }
  assert.equal(layoutText('ab ab ab', [latin], { size: 10, maxWidth: 12, maxLines: Infinity }).lines.length, 3);
});

test('white space collapses as in CSS white-space: normal', () => {
  const size = 10, lines = (text: string, maxWidth?: number) => layoutText(text, [latin], maxWidth === undefined ? { size } : { size, maxWidth }).lines.map((l) => [l.text, l.width]);
  const wide = layoutText('a\r\n\tb', [latin], { size, maxWidth: 1000 });
  assert.deepEqual([wide.lines.map((l) => l.text), wide.missing], [['a b'], []], 'a tab or a newline is a space, not a missing glyph');
  assert.deepEqual(lines('a  \t b', 1000), [['a b', px(500 + 250 + 520, size)]], 'a run of white space is one space');
  assert.deepEqual(lines('  ab  '), [['ab', px(1020, size)]], 'no space at the start or end of a line, unwrapped too');
  assert.deepEqual(lines(' \n '), [['', 0]]);
  assert.deepEqual(lines('a  b'), [['a  b', px(500 + 250 + 250 + 520, size)]], 'no-break spaces keep their count');
  assert.equal(layoutText('a　b', [latin, hangul], { size }).lines[0]!.text, 'a　b', 'a space with its own width, such as U+3000, is kept');
});

test('an ellipsis wider than maxWidth is the whole last line and its width shows the overflow', () => {
  const size = 10, maxWidth = 6;
  const { lines, ellipsis } = layoutText('ab ab', [latin], { size, maxWidth, maxLines: 1 });
  assert.equal(ellipsis, true);
  assert.deepEqual(lines.map((l) => [l.text, l.width]), [['…', px(900, size)]]);
  assert.ok(lines[0]!.width > maxWidth, 'the renderer clips it, as CSS text-overflow clips an ellipsis that does not fit');
});
