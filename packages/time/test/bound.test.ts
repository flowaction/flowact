import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readBound, toDateOnly, writeBound, type TimeValue, type WallTime } from '@flowact/time';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const at = (wall: number, dateOnly: boolean): TimeValue => ({ wall: wall as WallTime, dateOnly });
const nov27 = 20_419 * DAY;

test('readBound: a date-only end reads as the next day 00:00; a start or a timed end reads as it is', () => {
  assert.equal(readBound(at(nov27, true), true), nov27 + DAY);
  assert.equal(readBound(at(nov27, true), false), nov27);
  assert.equal(readBound(at(nov27 + 9 * HOUR, false), true), nov27 + 9 * HOUR);
});

test('writeBound: a date-only start writes its day, an end the day of the minute before', () => {
  const was = at(nov27 - 3 * DAY, true);
  assert.deepEqual(writeBound(was, nov27 + 9 * HOUR, false), at(nov27, true));
  assert.deepEqual(writeBound(was, nov27 + DAY, true), at(nov27, true));
  assert.deepEqual(writeBound(was, nov27 + DAY + 60_000, true), at(nov27 + DAY, true));
});

test('writeBound: a date-only value compares by day; a timed one by wall time', () => {
  assert.equal(writeBound(at(nov27, true), nov27 + 8 * HOUR, false), undefined);
  assert.equal(writeBound(at(nov27, true), nov27 + 17 * HOUR, true), undefined);
  assert.equal(writeBound(at(nov27 + HOUR, false), nov27 + HOUR, false), undefined);
  assert.deepEqual(writeBound(at(nov27 + HOUR, false), nov27 + 2 * HOUR, true), at(nov27 + 2 * HOUR, false));
});

test('writeBound: an empty field takes the field rule, a value takes its own', () => {
  assert.deepEqual(writeBound(undefined, nov27 + DAY, true, true), at(nov27, true));
  assert.deepEqual(writeBound(undefined, nov27 + DAY, true), at(nov27 + DAY, false));
  assert.deepEqual(writeBound(at(nov27, false), nov27 + DAY, true, true), at(nov27 + DAY, false));
});

test('toDateOnly: a time becomes its day; a date stays', () => {
  assert.deepEqual(toDateOnly(at(nov27 + 23 * HOUR, false)), at(nov27, true));
  assert.deepEqual(toDateOnly(at(-1, false)), at(-DAY, true));
  const d = at(nov27, true);
  assert.equal(toDateOnly(d), d);
});
