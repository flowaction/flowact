import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import { OutputError, readFont, subsetCff } from '@flowact/export';
import { cs, readCff, testCff, withCff } from './test-cff.ts';
import { testCollection, testFont } from './test-font.ts';

/** Indices of the subroutines that still have a body. */
const bodies = (subrs: readonly Uint8Array[]): number[] => subrs.flatMap((s, i) => (s.length ? [i] : []));
const sfntOf = (cff: Uint8Array, glyphs: number): Uint8Array =>
  withCff(testFont({ widths: Object.fromEntries(Array.from({ length: glyphs - 1 }, (_, i) => [String.fromCharCode(65 + i), 600])), outline: 'cff' }), [cff]);

// Name-keyed: 6 glyphs (.notdef, A..E), 5 local and 4 global subroutines (bias 107). A's hintmask byte 0x0a is the
// callsubr operator byte, so a walker that does not skip the mask fails.
const nameKeyed = {
  charStrings: [
    cs(500, 'rmoveto', 3 - 107, 'callgsubr', 'endchar'),
    cs(0, 10, 100, 10, 'hstem', 'hintmask', [0x0a], 1 - 107, 'callsubr', 'endchar'),
    cs(0 - 107, 'callsubr', 'endchar'),
    cs(10, 10, 'rmoveto', 0 - 107, 'callgsubr', 'endchar'),
    cs(3 - 107, 'callsubr', 1 - 107, 'callgsubr', 'endchar'),
    cs(20, 20, 'rlineto', 'endchar'),
  ],
  localSubrs: [[cs(1, 1, 'rlineto', 'return'), cs(2 - 107, 'callgsubr', 'return'), cs(2, 2, 'rlineto', 'return'),
    cs(3, 3, 'rlineto', 'return'), cs(4, 4, 'rlineto', 'return')]],
  globalSubrs: [cs(5, 5, 'rlineto', 'return'), cs(6, 6, 'rlineto', 'return'), cs(7, 7, 'rlineto', 'return'), cs(8, 8, 'rlineto', 'return')],
};

// CID-keyed: 5 glyphs over 3 Font DICTs, 1240 global subroutines (bias 1131). Global 1239 calls a local subroutine,
// which resolves in the Font DICT of the glyph that called it.
const cidKeyed = {
  cid: true,
  fdSelect: [0, 0, 1, 1, 2],
  charStrings: [
    cs(500, 'rmoveto', 'endchar'),
    cs(1239 - 1131, 'callgsubr', 'endchar'),
    cs(0 - 107, 'callsubr', 'endchar'),
    cs(1239 - 1131, 'callgsubr', 'endchar'),
    cs(1 - 107, 'callsubr', 'endchar'),
  ],
  globalSubrs: [...Array.from({ length: 1239 }, (_, i) => cs(i % 100, 0, 'rlineto', 'return')), cs(1 - 107, 'callsubr', 'return')],
  localSubrs: [[cs(1, 0, 'rlineto', 'return'), cs(2, 0, 'rlineto', 'return')], [cs(3, 0, 'rlineto', 'return'), cs(4, 0, 'rlineto', 'return')],
    [cs(5, 0, 'rlineto', 'return'), cs(6, 0, 'rlineto', 'return')]],
};

test('CFF subset keeps used glyphs and the subroutines they call', () => {
  const font = readFont(sfntOf(testCff(nameKeyed), 6));
  assert.equal(font.outline, 'cff');
  const subset = subsetCff(font, [1, 3, 5, 5]);
  assert.deepEqual(subset.glyphs, [0, 1, 3, 5, 5], 'glyphs[CID] is the original glyph id');
  const sub = readCff(subset.bytes);
  assert.equal(sub.charStrings.length, 5, '.notdef and one glyph per requested id, E twice');
  assert.deepEqual(sub.charset.map(sub.str), ['g1', 'g3', 'g5', 'g5'], 'name-keyed glyphs keep their names');
  assert.equal(sub.str(sub.top.get(2)![0]!), 'Test Font');
  assert.deepEqual(sub.strings, ['g1', 'g3', 'g5', 'Test Font'], 'names of dropped glyphs leave the String INDEX');
  assert.equal(sub.fds[0]!.subrs.length, 5, 'subroutine numbers keep their places');
  assert.deepEqual(bodies(sub.fds[0]!.subrs), [1], 'A calls local 1; local 3 is called only by the dropped D');
  assert.deepEqual(bodies(sub.globalSubrs), [0, 2, 3], '.notdef calls 3, C calls 0, local 1 calls 2');
  assert.deepEqual(sub.fds[0]!.subrs[1], nameKeyed.localSubrs[0]![1]);

  const ttc = withCff(testCollection([{ widths: { A: 600 }, outline: 'cff' }, { widths: { A: 1, B: 1, C: 1, D: 1 }, outline: 'cff' }]),
    [undefined, testCff(cidKeyed)]);
  const cid = readCff(subsetCff(readFont(ttc, { face: 1 }), [2, 3]).bytes);
  assert.equal(cid.str(cid.top.get(1230)![0]!) + '-' + cid.str(cid.top.get(1230)![1]!) + '-' + cid.top.get(1230)![2], 'Adobe-Identity-0');
  assert.deepEqual(cid.charset, [1, 2], 'identity charset');
  assert.deepEqual(cid.top.get(1234), [3], 'CIDCount');
  assert.deepEqual(cid.fds.map((fd) => fd.name), ['FD0', 'FD1'], 'the Font DICT no kept glyph uses is dropped');
  assert.deepEqual(cid.fdSelect, [0, 1, 1]);
  assert.equal(cid.globalSubrs.length, 1240);
  assert.deepEqual(bodies(cid.globalSubrs), [1239], 'bias 1131 for 1240 subroutines');
  assert.deepEqual(cid.fds.map((fd) => bodies(fd.subrs)), [[], [0, 1]], 'global 1239 called from FD1 resolves to local 1 of FD1');
});

test('subset reparses with the same charstrings for used glyphs', () => {
  for (const [cff, glyphs] of [[testCff(nameKeyed), [5, 1, 3]], [testCff(cidKeyed), [4, 2, 2]]] as const) {
    const original = readCff(cff).charStrings;
    const { bytes } = subsetCff(readFont(sfntOf(cff, original.length)), glyphs);
    const sub = readCff(bytes);
    assert.deepEqual(sub.charStrings, [0, ...glyphs].map((g) => original[g]), 'charstrings byte for byte, in the requested order');
    const again = subsetCff(readFont(sfntOf(bytes, sub.charStrings.length)), glyphs.map((_, i) => i + 1)).bytes;
    assert.deepEqual(again, bytes, 'subsetting the subset with all its glyphs gives the same bytes');
  }
});

test('a charstring with an arithmetic operator keeps every subroutine', () => {
  const cff = testCff({ ...nameKeyed, charStrings: [nameKeyed.charStrings[0]!, cs(1, 2, 'add', 'drop', 'endchar'), ...nameKeyed.charStrings.slice(2)] });
  const sub = readCff(subsetCff(readFont(sfntOf(cff, 6)), [1]).bytes);
  assert.deepEqual(bodies(sub.fds[0]!.subrs), [0, 1, 2, 3, 4]);
  assert.deepEqual(bodies(sub.globalSubrs), [0, 1, 2, 3]);
});

test('vstem hints left before hintmask count toward its mask bytes', () => {
  // hstem gives 2 stems and the 14 operands left before hintmask 7 more, so the mask is 2 bytes and its second byte
  // 0x0a is not the callsubr that follows.
  const cff = testCff({ ...nameKeyed, charStrings: [nameKeyed.charStrings[0]!,
    cs(0, 10, 100, 10, 'hstem', ...Array.from({ length: 7 }, (_, i) => [20 * i, 10]).flat(), 'hintmask', [0xff, 0x0a], 1 - 107, 'callsubr', 'endchar'),
    ...nameKeyed.charStrings.slice(2)] });
  assert.deepEqual(bodies(readCff(subsetCff(readFont(sfntOf(cff, 6)), [1]).bytes).fds[0]!.subrs), [1]);
});

const fontFormat = (e: unknown): boolean => e instanceof OutputError && e.code === 'font-format';

test('fonts and glyphs the subset cannot read are refused', () => {
  const font = readFont(sfntOf(testCff(nameKeyed), 6));
  assert.throws(() => subsetCff(font, [6]), RangeError);
  assert.throws(() => subsetCff(readFont(testFont({ widths: { A: 1 } })), [1]), fontFormat);
  assert.throws(() => subsetCff(readFont(sfntOf(testCff(nameKeyed), 7)), [1]), fontFormat, 'fewer CharStrings than maxp glyphs');
  const fixed = testCff({ charStrings: [cs('endchar'), cs([255, 0, 3, 0x80, 0], 'callsubr', 'endchar')],
    localSubrs: [Array.from({ length: 200 }, () => cs('return'))] });
  assert.throws(() => subsetCff(readFont(sfntOf(fixed, 2)), [1]), fontFormat, 'subroutine number 3.5');
  const seac = testCff({ charStrings: [cs('endchar'), cs(0, 0, 65, 66, 'endchar')] });
  assert.throws(() => subsetCff(readFont(sfntOf(seac, 2)), [1]), /seac/);
  const missing = testCff({ charStrings: [cs('endchar'), cs(5 - 107, 'callgsubr', 'endchar')] });
  assert.throws(() => subsetCff(readFont(sfntOf(missing, 2)), [1]), /subroutine 5/);
});

test('a subroutine fan-out that would walk 20^9 subroutines fails fast', () => {
  const globalSubrs = Array.from({ length: 10 }, (_, i) =>
    i === 9 ? cs(1, 1, 'rlineto', 'return') : cs(...Array.from({ length: 20 }, () => [i + 1 - 107, 'callgsubr']).flat(), 'return'));
  const font = readFont(sfntOf(testCff({ charStrings: [cs('endchar'), cs(0 - 107, 'callgsubr', 'endchar')], globalSubrs }), 2));
  const start = performance.now();
  assert.throws(() => subsetCff(font, [1]), fontFormat);
  timing.ok(performance.now() - start < 1000, `${(performance.now() - start).toFixed(0)} ms`);
});
