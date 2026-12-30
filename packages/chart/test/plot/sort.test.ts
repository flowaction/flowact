import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indices, sortBy } from '../../src/plot/sort.ts';

let seed = 3;
const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('sortBy orders as a stable comparator sort, ties of the first key broken by the second', () => {
  const n = 20_000;
  // Few distinct x so ties are common; y spans negatives, zeros of both signs, and the infinities.
  const x = Float64Array.from({ length: n }, () => Math.round(random() * 40) / 4 - 5);
  const y = Float64Array.from({ length: n }, (_, i) => (i % 97 === 0 ? -0 : i % 89 === 0 ? 0 : i % 1009 === 0 ? -Infinity : i % 1013 === 0 ? Infinity : (random() - 0.5) * 1e6));
  const want = Array.from({ length: n }, (_, j) => j).sort((a, b) => x[a]! - x[b]! || (y[a]! === y[b]! ? 0 : y[a]! - y[b]!));
  assert.deepEqual([...sortBy(sortBy(indices(n), y), x)], want);
});

test('sortBy keeps the order given for equal keys and leaves it unchanged', () => {
  const order = Uint32Array.from([4, 2, 0, 3, 1]);
  const key = Float64Array.from([1, 0, 1, 0, 1]);
  assert.deepEqual([...sortBy(order, key)], [3, 1, 4, 2, 0]);
  assert.deepEqual([...order], [4, 2, 0, 3, 1]);
  assert.deepEqual([...sortBy(new Uint32Array(0), key)], []);
});
