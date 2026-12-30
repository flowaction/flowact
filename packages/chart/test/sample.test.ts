import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bandColumns, linePoints } from '../src/sample.ts';

test('a line with at most two points per px keeps them all', () => {
  assert.deepEqual(linePoints([0, 0.2, 0.4, 0.6], [3, 1, 2, 5], 2), [0, 1, 2, 3]);
});

test('a denser line keeps the lowest and the highest point of each px column, in order', () => {
  // Column 0 holds x 0 to 0.9, column 1 the rest; x 2, the right edge, is in the last column.
  assert.deepEqual(linePoints([0, 0.3, 0.6, 0.9, 1.2, 1.5, 2], [5, 1, 9, 3, 4, 8, 2], 2), [1, 2, 5, 6]);
  assert.deepEqual(linePoints([-0.5, 0, 0.5, 1, 1, 1.5], [7, 7, 7, 2, 6, 4], 2), [0, 3, 4], 'a flat column keeps its first point, an x before 0 is in column 0');
});

test('a sampled line has at most two points per px column and keeps every column extreme', () => {
  let seed = 7;
  const rand = (): number => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
  const width = 100;
  const xs = Array.from({ length: 10_000 }, (_, i) => (i * width) / 9_999);
  const vs = xs.map(() => Math.floor(rand() * 1000));
  const kept = linePoints(xs, vs, width);
  assert.ok(kept.length <= 2 * width, `${kept.length} points`);
  assert.deepEqual(kept, [...kept].sort((a, b) => a - b), 'in order');
  for (let c = 0; c < width; c++) {
    const all = xs.flatMap((x, i) => (Math.min(Math.floor(x), width - 1) === c ? [vs[i]!] : []));
    const drawn = kept.filter((i) => Math.min(Math.floor(xs[i]!), width - 1) === c).map((i) => vs[i]!);
    assert.deepEqual([Math.min(...drawn), Math.max(...drawn)], [Math.min(...all), Math.max(...all)], `column ${c}`);
  }
});

test('bands become px columns from their lowest bottom to their highest top', () => {
  assert.deepEqual(bandColumns([0.2, 0.7, 1.5, 3.9], [1, 0, 2, 5], [3, 4, 2, 6], 3), [
    { x: 0, lo: 0, hi: 4 },
    { x: 1, lo: 2, hi: 2 },
    { x: 2, lo: 5, hi: 6 },
  ]);
  assert.deepEqual(bandColumns([], [], [], 3), []);
});

test('in rtl, where x is the width minus its ltr x, a dense line and dense bands take the mirror columns of ltr', () => {
  let seed = 11;
  const rand = (): number => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
  const width = 100;
  // Many points sit on whole px, a column edge, as bucket edges do when the plot width divides their count.
  const ltr = Array.from({ length: 1_001 }, (_, i) => (i * width) / 1_000);
  const rtl = ltr.map((x) => width - x);
  const vs = ltr.map(() => Math.floor(rand() * 1000));
  assert.deepEqual(linePoints(rtl, vs, width, true), linePoints(ltr, vs, width), 'the same points kept');
  const his = vs.map((v) => v + 5);
  assert.deepEqual(
    bandColumns(rtl, vs, his, width, true).map((c) => ({ ...c, x: width - 1 - c.x })),
    bandColumns(ltr, vs, his, width),
    'each rtl column is the mirror of an ltr column with the same range',
  );
  assert.notDeepEqual(linePoints(rtl, vs, width), linePoints(ltr, vs, width), 'rounding x down in rtl puts whole-px points in other columns');
});
