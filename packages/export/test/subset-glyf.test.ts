import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { type Font, OutputError, readFont, subsetGlyf } from '@flowact/export';
import { testCollection, testFont } from './test-font.ts';
import { components, glyfTestFont, glyphBytes, HINTING, leftSideBearing, tableBytes } from './test-glyf.ts';

const box = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// 0 .notdef, 1 A, 2 B, 3 acute (unmapped), 4 Á = A + acute, 5 Ǻ = Á + ring (nested), 6 ring (unmapped), 7 C, 8 D = B.
const accented = glyfTestFont([
  { advance: 500, lsb: 50, contours: [box(50, 0, 450, 700), box(100, 50, 400, 650)] },
  { char: 'A', advance: 600, lsb: 10, contours: [[[10, 0], [300, 700], [590, 0]]] },
  { char: 'B', advance: 620, lsb: 80, contours: [box(80, 0, 560, 700)] },
  { advance: 0, lsb: -200, contours: [[[-200, 750], [-100, 900], [-50, 750]]] },
  { char: 'Á', advance: 600, components: [{ glyph: 1 }, { glyph: 3, words: true }] },
  { char: 'Ǻ', advance: 600, components: [{ glyph: 4, transform: 1 }, { glyph: 6, words: true, transform: 4 }], instructions: [0xb0, 7] },
  { advance: 0, lsb: -180, contours: [box(-180, 760, -80, 860)] },
  { char: 'C', advance: 640, lsb: 40, contours: [box(40, 0, 600, 700)] },
  { char: 'D', advance: 650, components: [{ glyph: 2, transform: 2 }] },
]);
const font = readFont(accented);
const ids = (text: string, f: Font = font): number[] => [...text].map((c) => f.glyph(c.codePointAt(0)!));

const pad4 = (d: Uint8Array): Uint8Array => {
  const out = new Uint8Array((d.length + 3) & ~3);
  out.set(d);
  return out;
};

/** Subset glyph `i` equals its original's bytes with component ids renumbered, and keeps advance and bearing. */
function assertSameGlyphs(original: Font, subset: { bytes: Uint8Array; glyphs: readonly number[] }): void {
  const reparsed = readFont(subset.bytes);
  assert.equal(reparsed.glyphCount, subset.glyphs.length);
  assert.equal(reparsed.unitsPerEm, original.unitsPerEm);
  for (const [i, g] of subset.glyphs.entries()) {
    assert.equal(reparsed.advance(i), original.advance(g), `advance of glyph ${g}`);
    assert.equal(leftSideBearing(subset.bytes, i), leftSideBearing(original.bytes, g, original.face), `lsb of glyph ${g}`);
    const expected = pad4(glyphBytes(original.bytes, g, original.face)), v = new DataView(expected.buffer);
    for (const c of components(expected)) v.setUint16(c.at, subset.glyphs.indexOf(c.glyph));
    assert.deepEqual(pad4(glyphBytes(subset.bytes, i)), expected, `outline of glyph ${g}`);
  }
}

function sum(b: Uint8Array): number {
  const p = pad4(b), v = new DataView(p.buffer);
  let s = 0;
  for (let i = 0; i < p.length; i += 4) s = (s + v.getUint32(i)) >>> 0;
  return s;
}

test('glyf subset keeps used and composite component glyphs only', () => {
  const nested = subsetGlyf(font, ids('Ǻ'));
  assert.deepEqual(nested.glyphs, [0, 1, 3, 4, 5, 6], 'Ǻ reaches Á, A, acute and ring; .notdef always');
  assert.deepEqual(subsetGlyf(font, ids('BBÁ')).glyphs, [0, 1, 2, 3, 4]);
  assert.deepEqual(subsetGlyf(font, []).glyphs, [0]);
  assert.deepEqual(subsetGlyf(font, ids('D')).glyphs, [0, 2, 8], 'a scaled component is found');
  const subset = readFont(nested.bytes);
  assert.deepEqual(components(glyphBytes(nested.bytes, 4)).map((c) => c.glyph), [3, 5], 'Ǻ points at the renumbered Á and ring');
  assert.deepEqual(components(glyphBytes(nested.bytes, 3)).map((c) => c.glyph), [1, 2]);
  assert.equal(subset.glyph(0x41), 0, 'the subset cmap maps nothing');
  assert.deepEqual(subsetGlyf(font, ids('Ǻ')).bytes, nested.bytes, 'same input, same bytes');
});

test('subset reparses with the same widths and outlines', () => {
  const subset = subsetGlyf(font, ids('CǺ'));
  assert.deepEqual(subset.glyphs, [0, 1, 3, 4, 5, 6, 7], 'B is dropped, so later glyphs move down');
  assertSameGlyphs(font, subset);
  const instructions = glyphBytes(subset.bytes, subset.glyphs.indexOf(5));
  assert.deepEqual([...instructions.subarray(34, 38)], [0, 2, 0xb0, 7], 'composite instructions are kept');
  for (const [tag, bytes] of Object.entries(HINTING)) assert.deepEqual([...tableBytes(subset.bytes, tag)], bytes, `${tag} is kept`);
  assert.deepEqual([...tableDirectoryTags(subset.bytes)], ['cmap', 'cvt ', 'fpgm', 'glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'prep']);
  assert.equal(sum(subset.bytes), 0xb1b0afba, 'head.checksumAdjustment balances the file');
  const v = new DataView(subset.bytes.buffer);
  for (let i = 0; i < v.getUint16(4); i++) {
    const r = 12 + 16 * i, at = v.getUint32(r + 8), length = v.getUint32(r + 12);
    const table = subset.bytes.slice(at, at + length);
    if (i === tableDirectoryTags(subset.bytes).indexOf('head')) new DataView(table.buffer).setUint32(8, 0);
    assert.equal(v.getUint32(r + 4), sum(table), `checksum of table ${i}`);
  }
});

function tableDirectoryTags(bytes: Uint8Array): string[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset);
  return Array.from({ length: v.getUint16(4) }, (_, i) => String.fromCharCode(...bytes.subarray(12 + 16 * i, 16 + 16 * i)));
}

test('one face of a TrueType Collection becomes a standalone font', () => {
  const ttc = testCollection([{ widths: { a: 500 }, name: 'Face0' }, { widths: { a: 800, b: 300, c: 450 }, notdef: 900, name: 'Face1' }]);
  const face1 = readFont(ttc, { face: 1 });
  const subset = subsetGlyf(face1, ids('c', face1));
  assert.deepEqual(subset.glyphs, [0, 3]);
  assert.equal(new DataView(subset.bytes.buffer).getUint32(0), 0x00010000, 'an sfnt, not a collection');
  assertSameGlyphs(face1, subset);
  assert.deepEqual([0, 1].map((g) => readFont(subset.bytes).advance(g)), [900, 450]);
});

test('subsetting refuses CFF fonts, unknown glyphs and broken composites', () => {
  const cff = readFont(testFont({ widths: { a: 500 }, outline: 'cff' }));
  assert.throws(() => subsetGlyf(cff, [1]), (e) => e instanceof OutputError && e.code === 'font-format');
  assert.throws(() => subsetGlyf(font, [9]), RangeError);
  assert.throws(() => subsetGlyf(font, [1.5]), RangeError);
  const dangling = readFont(glyfTestFont([{ advance: 500 }, { char: 'x', advance: 500, components: [{ glyph: 7 }] }]));
  assert.throws(() => subsetGlyf(dangling, [1]), /refers to glyph 7/);
  const truncated = new Uint8Array(accented);
  const loca = tableBytes(truncated, 'loca'), lv = new DataView(loca.buffer, loca.byteOffset);
  lv.setUint16(2 * 9, lv.getUint16(2 * 8) + 6);
  assert.throws(() => subsetGlyf(readFont(truncated), ids('D')), (e) => e instanceof OutputError && /glyph 8 is truncated/.test(e.message));
  lv.setUint16(2 * 9, lv.getUint16(2 * 8) + 7);
  assert.throws(() => subsetGlyf(readFont(truncated), ids('D')), (e) => e instanceof OutputError && /glyph 8 is truncated/.test(e.message), 'component args past the glyph end');
});

// System fonts are read at run time by absolute path and never committed.
const local = [
  { path: '/System/Library/Fonts/Supplemental/AppleGothic.ttf', face: 0 },
  { path: '/System/Library/Fonts/Helvetica.ttc', face: 1 },
];
for (const { path, face } of local) {
  test(`local ${path.split('/').pop()} face ${face} subset reparses with the same widths and outlines`, { skip: !existsSync(path) && 'font not on this machine' }, () => {
    const f = readFont(new Uint8Array(readFileSync(path)), { face });
    const text = '\uAC04\uD2B8 \uCC28\uD2B8 2026-12-12 Project Schedule \uB2F4\uB2F9\uC790 \uC9C4\uD589\uB960 \uC644\uB8CC \uC608\uC815 \uC9C0\uC5F0 Àéîõü';
    const used = [...new Set(ids(text, f))];
    const subset = subsetGlyf(f, used);
    assertSameGlyphs(f, subset);
    console.log(`${f.name} face ${face}: ${used.length} used, ${subset.glyphs.length} kept of ${f.glyphCount}, ` +
      `${subset.bytes.length} B, deflate ${deflateSync(subset.bytes).length} B (font ${f.bytes.length} B)`);
  });
}
