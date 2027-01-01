// Filters that move with the day: the dates each one stands for, counted by hand on a calendar.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Instant } from '@flowact/recurrence';
import { refuseWhere, relativeDates, type BucketUnit, type ColumnFilter, type FilterSupport } from '@flowact/data';

const at = (iso: string): Instant => Date.parse(iso) as Instant;
/** Wednesday, 2026-07-01 at noon in UTC. */
const now = at('2026-07-01T12:00:00Z');
const dates = (unit: BucketUnit, from: number, to: number, options: Partial<Parameters<typeof relativeDates>[1]> = {}): string => {
  const d = relativeDates({ kind: 'relative', unit, from, to }, { zone: 'UTC', now, ...options });
  return `${d.from} ${d.to}`;
};

test('each unit counts its cells from the one that holds today, both ends included', () => {
  assert.equal(dates('day', 0, 0), '2026-07-01 2026-07-01');
  assert.equal(dates('day', -29, 0), '2026-06-02 2026-07-01', 'thirty days with today');
  assert.equal(dates('day', 0, 6), '2026-07-01 2026-07-07');
  assert.equal(dates('week', 0, 0), '2026-06-29 2026-07-05', 'weeks start on Monday');
  assert.equal(dates('week', 0, 0, { weekStart: 0 }), '2026-06-28 2026-07-04');
  assert.equal(dates('week', -1, 1), '2026-06-22 2026-07-12');
  assert.equal(dates('month', 0, 0), '2026-07-01 2026-07-31');
  assert.equal(dates('month', -5, -5), '2026-02-01 2026-02-28');
  assert.equal(dates('month', 19, 19), '2028-02-01 2028-02-29');
  assert.equal(dates('quarter', -1, -1), '2026-04-01 2026-06-30');
  assert.equal(dates('year', -1, 0), '2025-01-01 2026-12-31');
});

test('today is the day of the zone, on either side of its midnight and across a clock change', () => {
  assert.equal(dates('day', 0, 0, { zone: 'Asia/Seoul', now: at('2026-07-01T14:59:59Z') }), '2026-07-01 2026-07-01');
  assert.equal(dates('day', 0, 0, { zone: 'Asia/Seoul', now: at('2026-07-01T15:00:00Z') }), '2026-07-02 2026-07-02');
  assert.equal(dates('month', 0, 0, { zone: 'America/Los_Angeles', now: at('2026-07-01T06:59:59Z') }), '2026-06-01 2026-06-30');
  assert.equal(dates('day', -1, 1, { zone: 'America/New_York', now: at('2026-03-08T07:30:00Z') }), '2026-03-07 2026-03-09', 'the day of 23 hours');
});

test('months follow the calendar, and one without quarters takes the Gregorian ones', () => {
  assert.equal(dates('month', 0, 0, { calendarSystem: 'persian' }), '2026-06-22 2026-07-22', 'Tir 1405');
  assert.equal(dates('year', 0, 0, { calendarSystem: 'persian' }), '2026-03-21 2027-03-20');
  assert.equal(dates('quarter', 0, 0, { calendarSystem: 'hebrew' }), '2026-07-01 2026-09-30');
});

test('a server refuses an operator it did not declare, and a moving range that was not turned into dates', () => {
  const support = (ops: readonly FilterSupport[]) => ({ sort: [], maxSort: 0, filter: { a: ops }, where: { groups: ['and'], depth: 1 } }) as const;
  const refused = { kind: 'filter', key: 'a' };
  const where = (filter: ColumnFilter) => ({ kind: 'condition', key: 'a', filter }) as const;
  const compare = where({ kind: 'compare', op: 'greaterThan', value: 5 });
  assert.deepEqual(refuseWhere(compare, support(['number'])), refused, 'a server of 1.0');
  assert.equal(refuseWhere(compare, support(['number', 'compare'])), null);
  assert.deepEqual(refuseWhere(where({ kind: 'text', op: 'notContains', value: 'x' }), support(['contains', 'equals', 'startsWith'])), refused);
  assert.deepEqual(refuseWhere(where({ kind: 'relative', unit: 'week', from: 0, to: 0 }), support(['date'])), refused);
});
