// The heights of `cardHeight: 'auto'` without a page: places from measured and estimated cards, the drop index by the
// middle of a card, and an estimate that moves only when it is far off.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardHeights } from '../src/heights.ts';

const ids = ['a', 'b', 'c', 'd'];

test('cards start below the measured cards before them, and a card not measured counts with the estimate', () => {
  const h = cardHeights(100);
  assert.equal(h.start(ids, 4), 4 * 108);
  assert.equal(h.set(new Map([['a', 40], ['b', 150]])), true);
  assert.deepEqual([0, 1, 2, 3, 4, 9].map((i) => h.start(ids, i)), [0, 48, 206, 314, 422, 422], 'past the end is the end');
  assert.deepEqual([h.of('b'), h.of('c')], [150, 100], 'a mean near the estimate leaves the estimate');
  assert.deepEqual([h.at(ids, 47), h.at(ids, 48), h.at(ids, -5), h.at(ids, 9999)], [0, 1, 0, 3]);
});

test('the same sizes again move nothing', () => {
  const h = cardHeights(100);
  h.set(new Map([['a', 40]]));
  assert.equal(h.set(new Map([['a', 40]])), false);
  assert.equal(h.set(new Map()), false);
});

test('an estimate far from what the cards measure takes their mean', () => {
  const h = cardHeights(100);
  h.set(new Map([['a', 300], ['b', 200]]));
  assert.equal(h.of('c'), 250);
});

test('a drop goes after the cards whose middle is at or above the pointer, whatever their heights', () => {
  const h = cardHeights(100);
  h.set(new Map([['a', 40], ['b', 300], ['c', 60], ['d', 60]]));
  // Tops 0, 48, 356, 424; middles 20, 198, 386, 454.
  assert.deepEqual([-10, 19, 20, 197, 198, 385, 386, 454, 5000].map((y) => h.above(ids, y)), [0, 0, 1, 1, 2, 2, 3, 4, 4]);
  assert.equal(h.above([], 50), 0);
});

test('the drawn range covers the view and the cards near it', () => {
  const many = Array.from({ length: 100 }, (_, i) => i);
  const h = cardHeights(92);
  assert.deepEqual(h.range(many, 0, 400), { start: 0, end: 7 });
  assert.deepEqual(h.range(many, 5000, 5400), { start: 48, end: 57 });
  assert.deepEqual(h.range([], 0, 400), { start: 0, end: 0 });
});

test('a forgotten card counts with the estimate again', () => {
  const h = cardHeights(100);
  h.set(new Map([['a', 90], ['b', 110]]));
  h.prune((id) => id === 'b');
  // Places are read for a new list, as the board derives one when its records change.
  assert.equal(h.start(['a', 'b'], 2), 108 + 118);
});
