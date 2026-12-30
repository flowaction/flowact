import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TimeValue, WallTime } from '@flowact/time';
import { dayLimits, weekRows } from '../src/date-grid.ts';

const DAY = 86_400_000;
const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / DAY;
const MAR_10 = day(2026, 3, 10);

test('with no limit nothing is blocked and every pick is taken', () => {
  const limits = dayLimits({});
  assert.equal(limits.blocked(MAR_10), false);
  assert.equal(limits.frozen, false);
  assert.equal(limits.takes(MAR_10, MAR_10 + 6), true);
  assert.deepEqual([limits.min, limits.max], [undefined, undefined]);
});

test('min and max block the days outside them and leave their own day free', () => {
  const limits = dayLimits({ min: { wall: (MAR_10 * DAY) as WallTime, dateOnly: true }, max: { wall: ((MAR_10 + 2) * DAY) as WallTime, dateOnly: true } });
  assert.deepEqual([MAR_10 - 1, MAR_10, MAR_10 + 2, MAR_10 + 3].map(limits.blocked), [true, false, false, true]);
  assert.deepEqual([limits.min, limits.max], [MAR_10, MAR_10 + 2]);
});

test('unavailable is asked with the day as a date-only value at its UTC midnight', () => {
  const asked: TimeValue[] = [];
  const limits = dayLimits({ unavailable: (d) => (asked.push(d), d.wall === MAR_10 * DAY) });
  assert.deepEqual([limits.blocked(MAR_10), limits.blocked(MAR_10 + 1)], [true, false]);
  assert.deepEqual(asked, [
    { wall: MAR_10 * DAY, dateOnly: true },
    { wall: (MAR_10 + 1) * DAY, dateOnly: true },
  ]);
});

test('a pick is taken when both of its ends are free, whatever lies between them', () => {
  const limits = dayLimits({ unavailable: (d) => d.wall / DAY === MAR_10 + 3 });
  assert.equal(limits.takes(MAR_10, MAR_10 + 6), true, 'a range runs over a day it cannot start or end on');
  assert.equal(limits.takes(MAR_10 + 3, MAR_10 + 6), false);
  assert.equal(limits.takes(MAR_10, MAR_10 + 3), false);
});

test('an unbroken range is taken only when every day of it is free, from either end', () => {
  const limits = dayLimits({ unbroken: true, unavailable: (d) => d.wall / DAY === MAR_10 + 3 });
  assert.equal(limits.takes(MAR_10, MAR_10 + 2), true);
  assert.equal(limits.takes(MAR_10, MAR_10 + 6), false, 'the refused day lies between');
  assert.deepEqual([limits.reach(MAR_10, MAR_10 + 6), limits.reach(MAR_10 + 6, MAR_10)], [MAR_10 + 2, MAR_10 + 4]);
});

test('disabled and readOnly take no pick while leaving the days themselves free', () => {
  for (const limits of [dayLimits({ disabled: true }), dayLimits({ readOnly: true })]) {
    assert.equal(limits.frozen, true);
    assert.equal(limits.takes(MAR_10, MAR_10), false);
    assert.equal(limits.blocked(MAR_10), false, 'only a day outside the limits is marked');
  }
});

test('the week a day picks starts on the numbering first day, not on the weekday the row starts on', () => {
  // Sunday rows, ISO weeks: Sunday 2026-03-08 sits in the week of Monday 2026-03-02.
  const weeks = weekRows(0, { firstDay: 1, minimalDays: 4 });
  const sunday = day(2026, 3, 8);
  const { start } = weeks.week(sunday);
  assert.equal(start, day(2026, 3, 2));
  /** Whether the week pick is still taken while `off` cannot be picked. */
  const taken = (off: number) => dayLimits({ unavailable: (d) => d.wall / DAY === off }).takes(start, start + 6);
  assert.equal(taken(day(2026, 3, 2)), false, 'its first day is the Monday of the row above');
  assert.equal(taken(day(2026, 3, 8)), false, 'its last day is that Sunday');
  assert.equal(taken(day(2026, 3, 9)), true, 'the Monday the row starts is already the next week');
});
