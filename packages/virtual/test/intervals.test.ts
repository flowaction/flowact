import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexIntervals, type Interval } from '@flowact/virtual';

test('query matches a brute-force scan on random spans and windows', () => {
  let seed = 7;
  const rand = (n: number): number => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed % n;
  };
  for (let round = 0; round < 50; round++) {
    const spans: Interval<number>[] = Array.from({ length: rand(40) }, (_, id) => {
      const lo = rand(100);
      return { id, lo, hi: lo + rand(20) };
    });
    const index = indexIntervals(spans);
    for (let q = 0; q < 20; q++) {
      const start = rand(120);
      const end = start + 1 + rand(30);
      const expected = spans.filter((s) => s.lo < end && s.hi >= start).map((s) => s.id).sort((a, b) => a - b);
      assert.deepEqual([...index.query({ start, end })].sort((a, b) => a - b), expected);
    }
  }
});

test('an empty window and an empty index return nothing', () => {
  assert.deepEqual(indexIntervals([{ id: 'a', lo: 0, hi: 5 }]).query({ start: 3, end: 3 }), []);
  assert.deepEqual(indexIntervals([]).query({ start: 0, end: 10 }), []);
});

test('an interval with lo > hi or a NaN bound is refused with a RangeError', () => {
  assert.throws(() => indexIntervals([{ id: 'a', lo: 0, hi: 5 }, { id: 'b', lo: 6, hi: 2 }]), RangeError);
  assert.throws(() => indexIntervals([{ id: 'a', lo: Number.NaN, hi: 5 }]), RangeError);
  assert.throws(() => indexIntervals([{ id: 'a', lo: 0, hi: Number.NaN }]), RangeError);
  assert.deepEqual(indexIntervals([{ id: 'a', lo: 4, hi: 4 }]).query({ start: 4, end: 5 }), ['a'], 'a one-point interval is valid');
});

test('one span answers every window as it does beside a span out of reach', () => {
  for (const [lo, hi] of [[0, 0], [2, 5]] as const) {
    const one = indexIntervals([{ id: 'a', lo, hi }]);
    const two = indexIntervals([{ id: 'a', lo, hi }, { id: 'far', lo: 1000, hi: 1000 }]);
    assert.equal(one.size, 1);
    for (let start = -2; start < 8; start++) for (let end = -2; end < 8; end++) assert.deepEqual(one.query({ start, end }), two.query({ start, end }), `[${lo}, ${hi}] in [${start}, ${end})`);
  }
});
