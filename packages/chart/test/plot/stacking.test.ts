import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stack } from '../../src/plot/stacking.ts';

test('stacking with no offset starts each series where the one below ends', () => {
  assert.deepEqual(stack([[1, 2], [3, 4]]), { order: [0, 1], bands: [[[0, 1], [0, 2]], [[1, 4], [2, 6]]] });
  assert.deepEqual(stack([[2], [-1], [3]]).bands, [[[0, 2]], [[2, 1]], [[1, 4]]], 'a negative value steps back down');
});

test('diverging stack puts negative values below zero', () => {
  const { bands } = stack([[2, -1], [-3, 4], [1, -2]], { offset: 'diverging' });
  assert.deepEqual(bands, [
    [[0, 2], [0, -1]],
    [[0, -3], [0, 4]],
    [[2, 3], [-1, -3]],
  ]);
});

test('expand stack sums each category to 1', () => {
  const { bands } = stack([[1, 2, 0], [3, 2, 0], [4, 6, 0]], { offset: 'expand' });
  assert.deepEqual(bands.map((b) => b[0]), [[0, 0.125], [0.125, 0.5], [0.5, 1]]);
  assert.deepEqual(bands.map((b) => b[1]), [[0, 0.2], [0.2, 0.4], [0.4, 1]]);
  assert.deepEqual(bands.map((b) => b[2]), [[0, 0], [0, 0], [0, 0]], 'an all-zero category stays at 0');
  const mixed = stack([[2], [-2]], { offset: 'expand' }).bands;
  assert.deepEqual(mixed, [[[0, 0.5]], [[0, -0.5]]], 'negative shares go below 0; magnitudes sum to 1');
});

test('missing values count as 0 and series may be shorter', () => {
  assert.deepEqual(stack([[1, Number.NaN, 3], [1]]).bands, [[[0, 1], [0, 0], [0, 3]], [[1, 2], [0, 0], [3, 3]]]);
  assert.deepEqual(stack([[0, Number.POSITIVE_INFINITY], [5, 5]], { offset: 'diverging' }).bands, [[[0, 0], [0, 0]], [[0, 5], [0, 5]]], 'zero and non-finite sit at 0');
  assert.deepEqual(stack([]), { order: [], bands: [] });
});

test('stack orders pick the bottom series', () => {
  const late = [0, 0, 2];
  const middle = [0, 5, 0];
  const early = [1, 1, 1];
  const series = [late, middle, early];
  assert.deepEqual(stack(series, { order: 'none' }).order, [0, 1, 2]);
  assert.deepEqual(stack(series, { order: 'reverse' }).order, [2, 1, 0]);
  assert.deepEqual(stack(series, { order: 'appearance' }).order, [2, 1, 0], 'peak at 0, 1, 2');
  assert.deepEqual(stack(series, { order: 'ascending' }).order, [0, 2, 1], 'sums 2, 3, 5');
  assert.deepEqual(stack(series, { order: 'descending' }).order, [1, 2, 0]);
  assert.deepEqual(stack([[1], [2], [1]], { order: 'ascending' }).order, [0, 2, 1], 'ties keep the given order');
  const { bands } = stack(series, { order: 'ascending' });
  assert.deepEqual([bands[0]![2], bands[2]![2], bands[1]![2]], [[0, 2], [2, 3], [3, 3]], 'bands follow the order, indexed by the given series');
});

test('a 0 value sits where the stack below it ends in every offset', () => {
  const series = [[2, -3], [0, 0], [4, 1]];
  assert.deepEqual(stack(series, { offset: 'none' }).bands[1], [[2, 2], [-3, -3]], 'none: on the running sum');
  assert.deepEqual(stack(series, { offset: 'diverging' }).bands[1], [[2, 2], [0, 0]], 'diverging: on top of the positive values below');
  assert.deepEqual(stack(series, { offset: 'expand' }).bands[1], [[2 / 6, 2 / 6], [0, 0]], 'expand: on top of the positive shares below');
  assert.deepEqual(stack([[2], [Number.NaN], [4]], { offset: 'diverging' }).bands[1], [[2, 2]], 'a missing value counts as 0 and sits the same way');
});
