import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CalendarSpec, DayHours } from '@flowact/scheduling';
import type { TimeValue, WallTime } from '@flowact/time';
import { changedCalendar, changedValue, type RecurrenceValue, type TimeRange } from '../src/index.ts';

const at = (wall: number, dateOnly = false): TimeValue => ({ wall: wall as WallTime, dateOnly });

test('an edited value is written; an unchanged or partly entered one is not', () => {
  assert.deepEqual(changedValue(at(60_000), at(0)), at(60_000));
  assert.deepEqual(changedValue(at(0, true), at(0)), at(0, true), 'a change of kind at the same wall');
  assert.equal(changedValue(null, at(0)), null, 'emptied');
  assert.deepEqual(changedValue(at(0), null), at(0), 'filled');
  assert.equal(changedValue(at(0), at(0)), undefined);
  assert.equal(changedValue(null, null), undefined);
  assert.equal(changedValue(undefined, at(0)), undefined);
});

test('a duration in minutes is written only when it changes', () => {
  assert.equal(changedValue(600, 720), 600);
  assert.equal(changedValue(0, 720), 0, 'a zero length is a value');
  assert.equal(changedValue(null, 720), null, 'emptied');
  assert.equal(changedValue(720, null), 720, 'filled');
  assert.equal(changedValue(720, 720), undefined);
  assert.equal(changedValue(undefined, 720), undefined);
});

test('a recurrence is written when its rule text or its exception set changes', () => {
  const day = (d: number) => Date.UTC(2026, 10, d) as WallTime;
  const was = { rrule: 'FREQ=WEEKLY;BYDAY=MO,WE', exdate: [day(4), day(11)] };
  assert.equal(changedValue({ rrule: was.rrule, exdate: [day(11), day(4)] }, was), undefined, 'the same set in another order');
  assert.equal(changedValue({ ...was }, was), undefined);
  const weekly = { ...was, rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE' };
  assert.equal(changedValue(weekly, was), weekly);
  const fewer = { ...was, exdate: [day(4)] };
  assert.equal(changedValue(fewer, was), fewer);
  const stopped: RecurrenceValue = { rrule: null, exdate: [] };
  assert.equal(changedValue(stopped, was), stopped);
  assert.equal(changedValue(undefined, was), undefined);
});

test('a range differs when either end does', () => {
  const was: TimeRange = { start: at(0, true), end: at(86_400_000, true) };
  assert.equal(changedValue({ start: at(0, true), end: at(86_400_000, true) }, was), undefined);
  const later: TimeRange = { ...was, end: at(172_800_000, true) };
  assert.equal(changedValue(later, was), later);
  const open: TimeRange = { ...was, start: null };
  assert.equal(changedValue(open, was), open);
});

test('a calendar differs when its hours, names or ranges do, not when the same one arrives as new objects', () => {
  const hours: DayHours = [[540, 1020]];
  const week: DayHours[] = [[], hours, hours, hours, hours, hours, []];
  const short: DayHours[] = [[], [[540, 780]], [[540, 780]], [[540, 780]], [[540, 780]], [[540, 780]], []];
  const was: CalendarSpec = {
    week,
    exceptions: [[20_813, []]],
    exceptionNames: [[20_813, 'Christmas']],
    weeks: [{ from: 20_700, to: 20_730, week: short, name: 'Short days' }],
  };
  assert.equal(changedCalendar(was, was), undefined);
  const copy: CalendarSpec = {
    week: week.map((h) => h.map(([a, b]) => [a, b] as const)),
    exceptions: new Map([[20_813, []]]),
    exceptionNames: new Map([[20_813, 'Christmas']]),
    weeks: [{ from: 20_700, to: 20_730, week: short, name: 'Short days' }],
  };
  assert.equal(changedCalendar(copy, was), undefined, 'the same calendar read back from a store is not an edit');
  const edits: readonly (readonly [string, CalendarSpec])[] = [
    ['another name', { ...was, exceptionNames: [[20_813, 'Day off']] }],
    ['another day off', { ...was, exceptions: [[20_813, hours]] }],
    ['a longer range', { ...was, weeks: [{ from: 20_700, to: 20_731, week: short, name: 'Short days' }] }],
    ['a range with no name', { ...was, weeks: [{ from: 20_700, to: 20_730, week: short }] }],
    ['the week alone', { week }],
  ];
  for (const [what, next] of edits) assert.equal(changedCalendar(next, was), next, what);
  const named: CalendarSpec = { ...was, exceptionNames: [[20_813, 'Christmas'], [20_812, 'Christmas Eve']] };
  assert.equal(changedCalendar(named, was), undefined, 'a name on a day with no exception is dropped, so it is no edit');
});
