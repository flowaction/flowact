import assert from 'node:assert/strict';
import { test } from 'node:test';
import { epochMs, isoDate, keyField, type TimeValue, type WallTime } from '@flowact/time';
import { axisOf, chartCalendar, type AxisOptions } from '../src/axis.ts';

const HOUR = 3_600_000;
const ny = 'America/New_York';
const en: AxisOptions = { weekStart: 1, locale: 'en-US', calendarSystem: 'gregory' };
const instant = keyField<{ readonly at: number }>('at', epochMs);
const date = keyField<{ readonly on: string }>('on', isoDate);
const instants = (from: number, count: number, zone: string): TimeValue[] => Array.from({ length: count }, (_, h) => instant.read({ at: from + h * HOUR }, zone)!);
const dates = (zone: string, ...on: string[]): TimeValue[] => on.map((d) => date.read({ on: d }, zone)!);
const iso = (t: number) => new Date(t).toISOString().slice(0, 16);
const localHour = (t: number, zone: string) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', timeZone: zone }).format(t);

test('a DST day is 24 hour ticks from local midnight, and each instant sits in the tick of its local hour', () => {
  for (const [day, from, count] of [
    ['2026-03-08', '2026-03-08T00:30:00-05:00', 23],
    ['2026-11-01', '2026-11-01T00:30:00-04:00', 25],
  ] as const) {
    const at = Array.from({ length: count }, (_, h) => Date.parse(from) + h * HOUR);
    const axis = axisOf(instants(Date.parse(from), count, ny), 1200, en)!;
    assert.equal(axis.minor.length, 24, day);
    assert.equal(iso(axis.minor[0]!.start), `${day}T00:00`, `${day}: the first tick is local midnight, not UTC midnight`);
    assert.deepEqual(axis.minor.map((t) => t.text), ['12 AM', ...Array.from({ length: 11 }, (_, h) => `${h + 1} AM`), '12 PM', ...Array.from({ length: 11 }, (_, h) => `${h + 1} PM`)], day);
    assert.deepEqual(axis.major.map((t) => t.text), [new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(Date.parse(day))], day);
    for (const t of at) {
      const x = axis.x(instant.read({ at: t }, ny)!.wall);
      const tick = axis.minor.find((c) => c.x <= x && x < c.x + c.width)!;
      assert.equal(tick.text, localHour(t, ny), `${day} ${new Date(t).toISOString()}`);
    }
  }
  const [first, second] = [Date.parse('2026-11-01T01:30:00-04:00'), Date.parse('2026-11-01T01:30:00-05:00')].map((t) => instant.read({ at: t }, ny)!.wall);
  assert.equal(first, second, 'the repeated hour folds: both 1:30 instants have one wall clock, so one x');
});

test('ticks are in date order, and the axis spans whole days from the first value through the last', () => {
  const axis = axisOf(dates(ny, '2026-03-20', '2026-03-03', '2026-03-11'), 1200, en)!;
  assert.deepEqual([iso(axis.from), iso(axis.to)], ['2026-03-03T00:00', '2026-03-21T00:00']);
  assert.deepEqual(axis.minor.map((t) => t.text), Array.from({ length: 18 }, (_, i) => String(i + 3)));
  assert.deepEqual(axis.major.map((t) => t.text), ['March 2026']);
  for (const row of [axis.minor, axis.major]) row.slice(1).forEach((t, i) => assert.ok(t.start > row[i]!.start && t.x > row[i]!.x, `tick ${i + 1} after tick ${i}`));
  assert.ok(Math.abs(axis.minor.at(-1)!.x + axis.minor.at(-1)!.width - 1200) < 1e-6, 'the last day ends at the right edge');
});

test('date-only values never get hour ticks and sit on the same ticks in every zone', () => {
  const kiritimati = axisOf(dates('Pacific/Kiritimati', '2026-03-08'), 1200, en)!;
  assert.deepEqual([kiritimati.minor.map((t) => t.text), kiritimati.major.map((t) => t.text)], [['8'], ['March 2026']]);
  assert.deepEqual(axisOf(dates('Pacific/Pago_Pago', '2026-03-08'), 1200, en)!.minor, kiritimati.minor);
  assert.equal(axisOf(instants(Date.parse('2026-03-08T12:00:00Z'), 1, 'UTC'), 1200, en)!.minor.length, 24, 'one instant gets its day in hours');
});

test('coarser ticks as the span grows: hour steps, days, weeks from weekStart, months, years', () => {
  const span = (on: string[], width: number, options = en) => {
    const a = axisOf(dates(ny, ...on), width, options)!;
    return [a.minor[0]!.text, a.minor.length, a.major[0]?.text];
  };
  assert.deepEqual(span(['2026-03-01', '2026-05-31'], 1200), ['Feb 23', 14, 'March 2026'], 'weeks start Monday, the first one before the axis start');
  assert.deepEqual(span(['2026-03-01', '2026-05-31'], 1200, { ...en, weekStart: 0 }), ['Mar 1', 14, 'March 2026'], 'Sunday weeks');
  assert.deepEqual(span(['2026-01-01', '2026-12-31'], 1200), ['Jan', 12, '2026']);
  assert.deepEqual(span(['2020-06-01', '2029-06-01'], 1200), ['2020', 10, undefined]);
  const two = axisOf(instants(Date.parse('2026-03-09T00:00:00Z'), 48, 'UTC'), 1200, en)!;
  assert.deepEqual([two.minor.length, two.minor[1]!.text], [24, '2 AM'], 'two days of hours in steps of 2');
});

test('locale, hourCycle and calendarSystem change the text and the month cells, not the days', () => {
  const h23 = axisOf(instants(Date.parse('2026-03-09T00:00:00Z'), 24, 'UTC'), 1200, { ...en, hourCycle: 'h23' })!;
  assert.deepEqual([h23.minor[0]!.text, h23.minor[15]!.text], ['00', '15']);
  const persian = axisOf(dates(ny, '2026-03-01', '2026-05-31'), 1200, { ...en, calendarSystem: 'persian' })!;
  assert.deepEqual(
    persian.major.map((t) => [iso(t.start).slice(0, 10), t.text]),
    [
      ['2026-02-20', 'Esfand 1404 AP'],
      ['2026-03-21', 'Farvardin 1405 AP'],
      ['2026-04-21', 'Ordibehesht 1405 AP'],
      ['2026-05-22', 'Khordad 1405 AP'],
    ],
  );
  assert.deepEqual(persian.minor.map((t) => t.start), axisOf(dates(ny, '2026-03-01', '2026-05-31'), 1200, en)!.minor.map((t) => t.start), 'week cells stay Gregorian days');
  const ko = axisOf(dates(ny, '2026-03-08'), 1200, { ...en, locale: 'ko-KR' })!;
  assert.deepEqual([ko.minor[0]!.text, ko.major[0]!.text], ['8\uC77C', '2026\uB144 3\uC6D4']);
});

test('one calendar for text and month cells: calendarSystem, else the locale default, so fa-IR alone gives persian months', () => {
  assert.deepEqual([chartCalendar('fa-IR', undefined), chartCalendar('fa-IR', 'gregory'), chartCalendar('en-US', undefined), chartCalendar('th-TH', undefined)], ['persian', 'gregory', 'gregory', 'buddhist']);
  assert.throws(() => chartCalendar('en-US', 'foo'), RangeError);
  const on = ['2026-03-01', '2026-05-31'];
  const fa = { weekStart: 1, locale: 'fa-IR' };
  const persian = axisOf(dates(ny, ...on), 1200, { ...fa, calendarSystem: chartCalendar('fa-IR', undefined) })!;
  const month = new Intl.DateTimeFormat('fa-IR', { month: 'long', year: 'numeric', calendar: 'persian', timeZone: 'UTC' });
  assert.deepEqual(
    persian.major.map((t) => [iso(t.start).slice(0, 10), t.text]),
    ['2026-02-20', '2026-03-21', '2026-04-21', '2026-05-22'].map((d) => [d, month.format(Date.parse(d))]),
    'month cells start on persian month starts and read in persian',
  );
  const gregory = axisOf(dates(ny, ...on), 1200, { ...fa, calendarSystem: chartCalendar('fa-IR', 'gregory') })!;
  const gregorian = new Intl.DateTimeFormat('fa-IR', { month: 'long', year: 'numeric', calendar: 'gregory', timeZone: 'UTC' });
  assert.deepEqual(
    gregory.major.map((t) => [iso(t.start).slice(0, 10), t.text]),
    ['2026-03-01', '2026-04-01', '2026-05-01'].map((d) => [d, gregorian.format(Date.parse(d))]),
    'an explicit gregory keeps Gregorian cells and text, in Persian words',
  );
});

test('a stray far-off value gives a few stepped year ticks, not one per year; a calendar keeps year step 1', () => {
  const stray = [...instants(Date.parse('2026-03-08T12:00:00Z'), 1, 'UTC'), { wall: 8.64e15 as WallTime, dateOnly: false }];
  const wide = axisOf(stray, 1200, en)!;
  assert.ok(wide.minor.length <= 1200 / 44 + 2, `${wide.minor.length} year ticks over 273,000 years`);
  assert.ok(wide.minor.every((t) => t.width >= 44), 'every year tick fits its label');
  const decades = axisOf(dates(ny, '1900-01-01', '2026-03-08'), 1200, en)!;
  assert.deepEqual([decades.minor[0]!.text, decades.minor[1]!.text], ['1900', '1905'], 'five-year ticks from a multiple of five');
  const persian = axisOf(dates(ny, '1900-01-01', '2026-03-08'), 1200, { ...en, calendarSystem: 'persian' })!;
  assert.deepEqual([persian.minor.length, persian.minor.at(-1)!.text], [127, '1404 AP'], 'persian years 1278 to 1404, one tick each');
});

test('no values or no width, no axis', () => {
  assert.equal(axisOf([], 1200, en), undefined);
  assert.equal(axisOf(dates(ny, '2026-03-08'), 0, en), undefined);
});

test('a given range is the axis: its edges at x 0 and the width, with or without values', () => {
  const wall = (s: string) => Date.parse(`${s}Z`) as WallTime;
  const range = { from: wall('2026-03-09T00:00'), to: wall('2026-03-16T00:00') };
  for (const values of [dates(ny, '2026-03-03', '2026-03-18'), []]) {
    const axis = axisOf(values, 700, en, range)!;
    assert.deepEqual([axis.from, axis.to], [range.from, range.to]);
    assert.deepEqual([axis.x(range.from), axis.x(range.to)], [0, 700]);
    assert.deepEqual(axis.minor.map((t) => t.text), ['9', '10', '11', '12', '13', '14', '15'], `${values.length} values`);
  }
  const hours = axisOf(instants(Date.parse('2026-03-08T00:30:00-05:00'), 23, ny), 1200, en, { from: wall('2026-03-08T06:00'), to: wall('2026-03-08T12:00') })!;
  assert.deepEqual([hours.minor[0]!.text, hours.minor.length, hours.x(wall('2026-03-08T09:00'))], ['6 AM', 6, 600], 'a range of hours on the DST day');
});

test('rtl mirrors the axis: each x and each tick is the width minus its ltr place, and time reads back the same', () => {
  const values = instants(Date.parse('2026-03-08T00:30:00-05:00'), 23, ny);
  const ltr = axisOf(values, 1200, en)!;
  const rtl = axisOf(values, 1200, { ...en, direction: 'rtl' })!;
  assert.deepEqual([rtl.from, rtl.to], [ltr.from, ltr.to]);
  for (const v of values) assert.equal(rtl.x(v.wall), 1200 - ltr.x(v.wall));
  for (const x of [0, 1, 49.9, 50, 600, 1199]) assert.equal(rtl.time(1200 - x), ltr.time(x), `x ${x}`);
  for (const [l, r] of [[ltr.minor, rtl.minor], [ltr.major, rtl.major]] as const) {
    assert.deepEqual(r.map((t) => [t.start, t.end, t.text, t.width]), l.map((t) => [t.start, t.end, t.text, t.width]), 'same cells in date order');
    for (const [i, t] of r.entries()) assert.equal(t.x, 1200 - l[i]!.x - l[i]!.width, t.text);
  }
});
