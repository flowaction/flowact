import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Bucket } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';
import { barsOf } from '../src/bucket.ts';

const DAY = 86_400_000;
const day = (n: number, count: number, aggregates: Bucket['aggregates'] = {}): Bucket => ({ from: (n * DAY) as WallTime, to: ((n + 1) * DAY) as WallTime, count, aggregates });

test('a bucket draws its count, or the aggregate named, as sent; a missing or null aggregate is no value', () => {
  const buckets = [day(0, 3, { hours: 7.5, avg: null }), day(1, 0, {}), day(3, 2, { hours: 0, avg: 2.25 })];
  assert.deepEqual(barsOf({ kind: 'bucket', buckets }).values, [3, 0, 2]);
  assert.deepEqual(barsOf({ kind: 'bucket', buckets, aggregate: 'hours' }).values, [7.5, null, 0]);
  assert.deepEqual(barsOf({ kind: 'bucket', buckets, aggregate: 'avg' }).values, [null, null, 2.25]);
  assert.deepEqual(barsOf({ kind: 'bucket', buckets }).buckets, buckets.map(({ from, to }) => ({ from, to })), 'ranges as sent, the gap after day 1 kept');
});

test('an aggregate key only an object inherits, such as constructor, is no value', () => {
  const buckets = [day(0, 1, { hours: 2 }), day(1, 1, { constructor: 4 })];
  for (const aggregate of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    assert.deepEqual(barsOf({ kind: 'bucket', buckets: buckets.slice(0, 1), aggregate }).values, [null], aggregate);
  }
  assert.deepEqual(barsOf({ kind: 'bucket', buckets, aggregate: 'constructor' }).values, [null, 4], 'an own key of that name is read');
});

test('buckets out of order or overlapping, and values below 0 or not finite, throw RangeError', () => {
  assert.throws(() => barsOf({ kind: 'bucket', buckets: [day(1, 1), day(0, 1)] }), RangeError);
  assert.throws(() => barsOf({ kind: 'bucket', buckets: [day(0, 1), { ...day(0, 1), from: (DAY / 2) as WallTime }] }), RangeError);
  for (const bad of [-1, Number.NaN, Infinity]) {
    assert.throws(() => barsOf({ kind: 'bucket', buckets: [day(0, bad)] }), RangeError, `count ${bad}`);
    assert.throws(() => barsOf({ kind: 'bucket', buckets: [day(0, 1, { x: bad })], aggregate: 'x' }), RangeError, `aggregate ${bad}`);
  }
});
