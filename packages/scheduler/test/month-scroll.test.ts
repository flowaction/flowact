import assert from 'node:assert/strict';
import { test } from 'node:test';
import { schedulerMonthScroll, startOfWeek } from '@flowact/scheduler';
import { canvasFrom, topFor, weeksAround } from '../src/month-scroll.ts';
import { DAY, at } from './helpers.ts';

const WEEK = 7 * DAY;
const first = startOfWeek(at('2000-01-03'), 1);
const end = first + 3000 * WEEK;

test('the view starts with the first week of the month, or later where the date would not be in view', () => {
  const june = startOfWeek(at('2027-06-01'), 1);
  const late = startOfWeek(at('2027-06-28'), 1);
  assert.equal(topFor(june, june, 6), june);
  assert.equal(topFor(june, late, 6), june);
  assert.equal(topFor(june, late, 3), late - 2 * WEEK, 'the week of the date is the last of three');
  assert.equal(topFor(june, late, 0.5), late, 'a view under a week high starts with that week');
});

test('the weeks drawn hold the view and four more on each side, inside the first and the last week', () => {
  const top = first + 100 * WEEK;
  assert.deepEqual(weeksAround(top, 6, first, end), { from: top - 4 * WEEK, to: top + 10 * WEEK });
  assert.deepEqual(weeksAround(top + WEEK / 2, 6, first, end), { from: top - 4 * WEEK, to: top + 11 * WEEK });
  assert.deepEqual(weeksAround(first, 6, first, end), { from: first, to: first + 10 * WEEK });
  assert.deepEqual(weeksAround(end - 6 * WEEK, 6, first, end), { from: end - 10 * WEEK, to: end });
});

test('the canvas is around its week, and stays inside the first and the last week', () => {
  assert.equal(canvasFrom(first + 1500 * WEEK, first, end), first + 980 * WEEK);
  assert.equal(canvasFrom(first + 2 * WEEK, first, end), first);
  assert.equal(canvasFrom(end - WEEK, first, end), end - 1040 * WEEK);
});

test('a number of weeks that is none is refused', () => {
  for (const weeks of [0, 1.5, NaN]) assert.throws(() => schedulerMonthScroll({ weeks }), RangeError);
});
