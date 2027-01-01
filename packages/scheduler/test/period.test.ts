// The period view: a consumer function gives the half-open range of whole days for a date.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { wallFields, wallTime, type WallTime } from '@flowact/recurrence';
import { eventOccurrences, startOfWeek, stepDate, viewRange, type SchedulerPeriod } from '@flowact/scheduler';
import { isoDateTime, keyField } from '@flowact/time';
import { DAY, HOUR, at, fmt } from './helpers.ts';

const midnight = (t: WallTime): WallTime => (Math.floor(t / DAY) * DAY) as WallTime;
const fourDays: SchedulerPeriod = (d) => ({ from: midnight(d), to: (midnight(d) + 4 * DAY) as WallTime });
const twoWeeks: SchedulerPeriod = (d, weekStart) => {
  const monday = startOfWeek(wallTime(2026, 1, 5), weekStart);
  const from = monday + Math.floor((startOfWeek(d, weekStart) - monday) / (14 * DAY)) * 14 * DAY;
  return { from: from as WallTime, to: (from + 14 * DAY) as WallTime };
};
const calendarMonth: SchedulerPeriod = (d) => {
  const { year, month } = wallFields(d);
  return { from: wallTime(year, month, 1), to: wallTime(year, month + 1, 1) };
};
const show = (r: { from: number; to: number }) => `${fmt(r.from)} ~ ${fmt(r.to)}`;

test('the range is what the period function gives, end exclusive', () => {
  const r = viewRange('period', at('2026-03-04 10:00'), { period: fourDays });
  assert.equal(show(r), '2026-03-04 00:00 ~ 2026-03-08 00:00');
  assert.equal((r.to - r.from) / DAY, 4, 'four days drawn, the end day not');
});

test('next starts at the end; previous ends at the start; the two never share a day', () => {
  for (const [name, period] of [['four days from the date', fourDays], ['two weeks from a week start', twoWeeks], ['calendar month', calendarMonth]] as const) {
    let date = at('2026-03-04 10:00');
    const seen: string[] = [];
    for (const dir of [1, 1, -1, -1, -1] as const) {
      const was = viewRange('period', date, { period });
      date = stepDate('period', date, dir, { period });
      const now = viewRange('period', date, { period });
      if (dir === 1) assert.equal(now.from, was.to, `${name} next`);
      else assert.equal(now.to, was.from, `${name} previous`);
      seen.push(show(now));
    }
    assert.equal(new Set(seen).size, 4, `${name}: ${seen.join(', ')}`);
  }
  assert.equal(show(viewRange('period', stepDate('period', at('2026-03-04'), -1, { period: fourDays }), { period: fourDays })), '2026-02-28 00:00 ~ 2026-03-04 00:00');
  assert.equal(show(viewRange('period', stepDate('period', at('2026-03-04'), -1, { period: calendarMonth }), { period: calendarMonth })), '2026-02-01 00:00 ~ 2026-03-01 00:00');
});

test('the period function gets the component week start', () => {
  for (const [weekStart, from] of [[1, '2026-03-02 00:00'], [0, '2026-03-01 00:00']] as [number, string][]) {
    const r = viewRange('period', at('2026-03-04'), { weekStart, period: twoWeeks });
    assert.equal(fmt(r.from), from, String(weekStart));
  }
  assert.equal(fmt(viewRange('period', at('2026-03-04'), { period: twoWeeks }).from), '2026-03-02 00:00', 'Monday without a setting');
});

test('a period that is not whole days holding the date is refused, and the view needs one', () => {
  assert.throws(() => viewRange('period', at('2026-03-04')), TypeError);
  assert.throws(() => viewRange('period', at('2026-03-04'), { period: () => ({ from: at('2026-03-05'), to: at('2026-03-06') }) }), RangeError);
  assert.throws(() => viewRange('period', at('2026-03-04 10:00'), { period: (d) => ({ from: d, to: (d + DAY) as WallTime }) }), RangeError);
});

test('a period over the New York DST start day holds the whole wall day and its events at their wall times', () => {
  const NY = 'America/New_York';
  const day: SchedulerPeriod = (d) => ({ from: midnight(d), to: (midnight(d) + DAY) as WallTime });
  interface Rec {
    readonly id: string;
    readonly start: string;
    readonly end: string;
  }
  const records = createStore<Rec>({
    getId: (r) => r.id,
    records: [
      { id: 'before', start: '2026-03-08T06:30:00Z', end: '2026-03-08T07:30:00Z' },
      { id: 'after', start: '2026-03-08T07:30:00Z', end: '2026-03-08T08:30:00Z' },
      { id: 'late', start: '2026-03-09T03:30:00Z', end: '2026-03-09T04:30:00Z' },
      { id: 'next', start: '2026-03-09T04:00:00Z', end: '2026-03-09T05:00:00Z' },
    ],
  });
  const fields = { start: keyField<Rec>('start', isoDateTime), end: keyField<Rec>('end', isoDateTime) };
  const r = viewRange('period', at('2026-03-08 12:00'), { period: day });
  assert.equal(show(r), '2026-03-08 00:00 ~ 2026-03-09 00:00');
  assert.equal(r.to - r.from, 24 * HOUR, 'wall day, though 23 hours elapse in New York');
  const drawn = eventOccurrences({ records, fields, zone: NY }, r).map((o) => `${o.id} ${fmt(o.start)}`);
  assert.deepEqual(drawn, ['before 2026-03-08 01:30', 'after 2026-03-08 03:30', 'late 2026-03-08 23:30']);
  assert.equal(fmt(stepDate('period', r.from, 1, { period: day })), '2026-03-09 00:00');
});
