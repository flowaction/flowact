import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitLabels, linearTicks, logTicks, niceLinear, ScaleError, symlogTicks } from '../../src/plot/ticks.ts';

const reason = (r: ScaleError['reason']) => (e: unknown) => e instanceof ScaleError && e.reason === r;

test('linear ticks across 0 take the first nice step that fits the count', () => {
  assert.deepEqual(linearTicks(-7, 13, 4), [0, 10], 'step 5 needs 5 intervals from -10 to 15, step 10 needs 3');
  assert.deepEqual(niceLinear(-7, 13, 4), [-10, 20]);
  assert.deepEqual(linearTicks(-0.35, -0.05, 4), [-0.3, -0.2, -0.1]);
  assert.deepEqual(linearTicks(-0.35, -0.05, 3), [-0.2], 'step 0.1 needs 4 intervals from -0.4 to 0');
  assert.deepEqual(linearTicks(1e15, 1e15 + 4, 4), [1e15, 1e15 + 1, 1e15 + 2, 1e15 + 3, 1e15 + 4], 'large magnitudes keep whole steps');
});

test('nice ends and linear ticks end for every input: reversed, equal, across 0 at one interval, or a typed error', () => {
  assert.deepEqual(niceLinear(13, -7, 4), niceLinear(-7, 13, 4), 'reversed ends give the same low-first result');
  assert.deepEqual(linearTicks(13, -7, 4), linearTicks(-7, 13, 4), 'and the same ascending ticks');
  assert.deepEqual([niceLinear(5, 5, 4), linearTicks(5, 5, 4)], [[5, 5], [5]], 'equal ends stay put');
  assert.deepEqual(niceLinear(-1, 1, 1), [-1, 1], 'a span across 0 takes two intervals when the count allows one');
  assert.deepEqual(niceLinear(-3, 7, 1), [-10, 10]);
  assert.deepEqual(niceLinear(0, 10, 0.5), [0, 10], 'a count under 1 still finds a step');
  const [tinyLo, tinyHi] = niceLinear(0, 1e-30, 1e300);
  assert.ok(tinyLo === 0 && Math.abs(tinyHi - 1e-30) < 1e-42, `a span over count that underflows to 0 still ends: ${tinyLo}, ${tinyHi}`);
  for (const [a, b] of [[Number.NaN, 1], [0, Infinity], [-Infinity, 0], [-1e308, 1e308]]) {
    assert.throws(() => niceLinear(a!, b!, 4), reason('not-finite'), `${a} to ${b}`);
    assert.throws(() => linearTicks(a!, b!, 4), reason('not-finite'), `${a} to ${b} ticks`);
  }
  assert.throws(() => niceLinear(0, 1.5e308, 1), reason('not-finite'), 'only an infinite step would fit');
  for (const count of [0, -1, Number.NaN, Infinity]) assert.throws(() => niceLinear(0, 10, count), reason('option'), `count ${count}`);
  for (const interval of [0, -1, Number.NaN, Infinity]) assert.throws(() => linearTicks(0, 10, 4, interval), reason('option'), `interval ${interval}`);
});

test('log ticks thin powers of ten to fit and stay exact below 1', () => {
  assert.deepEqual(logTicks(1, 1e6, 3), [1, 100, 1e4, 1e6]);
  assert.deepEqual(logTicks(0.001, 1, 5), [0.001, 0.01, 0.1, 1]);
  assert.deepEqual(logTicks(1, 1000, 10), [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]);
  assert.deepEqual(logTicks(2, 8, 5), [2, 5], 'inside one decade');
  assert.deepEqual(logTicks(3, 4, 5), [3, 3.2, 3.4, 3.6, 3.8, 4], 'linear when no two 1-2-5 values fall inside');
});

test('symlog ticks mirror around 0', () => {
  assert.deepEqual(symlogTicks(-100, 100, 6), [-100, -10, -1, 0, 1, 10, 100]);
  assert.deepEqual(symlogTicks(0, 1e6, 3), [0, 1, 1e3, 1e6], 'every third exponent down from the top');
  assert.deepEqual(symlogTicks(5, 50, 5), [10, 20, 30, 40, 50], 'one power inside: linear');
});

test('label fitting keeps every kth label so none come within the gap', () => {
  const labels = Array.from({ length: 10 }, (_, i) => ({ at: i * 50, size: 60 }));
  assert.deepEqual(fitLabels(labels), [0, 2, 4, 6, 8], '50 px apart is less than 60 + 4, 100 is enough');
  assert.deepEqual(fitLabels(labels.map((l) => ({ ...l, at: 450 - l.at }))), [0, 2, 4, 6, 8], 'a reversed axis');
  assert.deepEqual(fitLabels(labels, 40), [0, 2, 4, 6, 8]);
  assert.deepEqual(fitLabels(labels, 41), [0, 3, 6, 9]);
  assert.deepEqual(fitLabels(labels.map((l) => ({ ...l, size: 40 }))), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(fitLabels([{ at: 0, size: 900 }, { at: 10, size: 900 }]), [0], 'the first label when none fit together');
  assert.deepEqual(fitLabels([]), []);
});
