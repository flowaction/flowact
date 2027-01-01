import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bucketEnd, bucketStart } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';
import type { Minute } from '@flowact/scheduling';
import { cellsIn, scaleWidth, timeScale } from '@flowact/timeline';
import { PRESET_NAMES, presetCalendar, presetRange, presetsOf, presetSnap, presetZoom, shiftDate, type TimelinePreset } from '../src/range.ts';

const at = (iso: string) => Date.parse(`${iso}Z`) as WallTime;
const iso = (t: number) => new Date(t).toISOString().slice(0, 16);
const span = (preset: TimelinePreset, date: string, weekStart?: number) => {
  const r = presetRange(preset, at(date), weekStart);
  return [iso(r.from), iso(r.to)];
};

test('the day preset shows the day from 00:00 to the next 00:00, DST days included', () => {
  assert.deepEqual(span('day', '2026-03-08T15:20'), ['2026-03-08T00:00', '2026-03-09T00:00']);
  assert.deepEqual(span('day', '2026-11-01T00:00'), ['2026-11-01T00:00', '2026-11-02T00:00']);
});

test('the week preset shows seven days from the weekStart day', () => {
  assert.deepEqual(span('week', '2026-03-04T10:00'), ['2026-03-02T00:00', '2026-03-09T00:00'], 'Monday default');
  assert.deepEqual(span('week', '2026-03-04T10:00', 0), ['2026-03-01T00:00', '2026-03-08T00:00'], 'Sunday');
  assert.deepEqual(span('week', '2026-03-08T23:59', 1), ['2026-03-02T00:00', '2026-03-09T00:00'], 'a Sunday ends a Monday week');
});

test('the month preset shows the month around the date, 1st 00:00 to the next 1st, leap February included', () => {
  const cases = [
    ['2026-03-17T15:20', '2026-03-01T00:00', '2026-04-01T00:00'],
    ['2028-02-29T23:59', '2028-02-01T00:00', '2028-03-01T00:00'],
    ['2026-12-01T00:00', '2026-12-01T00:00', '2027-01-01T00:00'],
    ['2026-02-11T00:00', '2026-02-01T00:00', '2026-03-01T00:00'],
  ] as const;
  for (const [date, from, to] of cases) assert.deepEqual(span('month', date), [from, to], date);
});

test('the quarter preset shows three months from the first month of the quarter', () => {
  const cases = [
    ['2026-03-04T00:00', '2026-01-01T00:00', '2026-04-01T00:00'],
    ['2026-04-01T00:00', '2026-04-01T00:00', '2026-07-01T00:00'],
    ['2026-06-30T23:59', '2026-04-01T00:00', '2026-07-01T00:00'],
    ['2026-11-15T12:00', '2026-10-01T00:00', '2027-01-01T00:00'],
  ] as const;
  for (const [date, from, to] of cases) assert.deepEqual(span('quarter', date), [from, to], date);
});

test('previous and next move by the preset: a day, a week, a month, a quarter, the day of month clamped', () => {
  const cases = [
    ['day', '2026-03-31T10:00', 1, '2026-04-01T10:00'],
    ['week', '2026-03-04T10:00', -1, '2026-02-25T10:00'],
    ['month', '2026-01-31T10:00', 1, '2026-02-28T10:00'],
    ['month', '2026-01-15T00:00', -1, '2025-12-15T00:00'],
    ['quarter', '2026-01-31T10:00', 1, '2026-04-30T10:00'],
    ['quarter', '2026-02-15T00:00', -1, '2025-11-15T00:00'],
  ] as const;
  for (const [preset, date, n, want] of cases) assert.equal(iso(shiftDate(preset, at(date), n)), want, `${preset} ${date} ${n}`);
  assert.deepEqual(span('month', iso(shiftDate('month', at('2026-01-31T00:00'), 1))), ['2026-02-01T00:00', '2026-03-01T00:00'], 'all of February');
});

/** The header cells of `preset` around `date` in a pane `pane` px wide: count, first start, and the px of a full cell. */
function ticks(preset: TimelinePreset, date: string, pane: number) {
  const range = presetRange(preset, at(date));
  const zoom = presetZoom(preset, range, pane);
  const scale = timeScale({ start: (range.from / 60_000) as Minute, end: (range.to / 60_000) as Minute, zoom });
  const cells = cellsIn(scale, zoom.rows.at(-1)!, 0, scaleWidth(scale));
  return { count: cells.length, first: iso(cells[0]!.start * 60_000), cell: cells[1]!.width, width: scaleWidth(scale), unit: zoom.rows.at(-1)!.unit };
}

test('cells are hours under day, days under week and month, weeks under quarter; a DST day has 24 hours', () => {
  assert.deepEqual(ticks('day', '2026-03-08T12:00', 0), { count: 24, first: '2026-03-08T00:00', cell: 40, width: 960, unit: 'hour' });
  assert.deepEqual(ticks('day', '2026-11-01T12:00', 0).count, 24);
  assert.deepEqual(ticks('week', '2026-03-04T00:00', 0), { count: 7, first: '2026-03-02T00:00', cell: 48, width: 336, unit: 'day' });
  assert.deepEqual(ticks('month', '2026-02-11T00:00', 0), { count: 28, first: '2026-02-01T00:00', cell: 32, width: 896, unit: 'day' });
  const q = ticks('quarter', '2026-03-04T00:00', 0);
  assert.deepEqual([q.count, q.first, q.unit], [14, '2025-12-29T00:00', 'week'], 'Monday weeks over Jan 1 (Thu) to Apr 1');
  assert.ok(Math.abs(q.cell - 40) < 1e-9 && Math.abs(q.width - (90 * 40) / 7) < 1e-9, `40 px a week over 90 days: ${q.cell}, ${q.width}`);
});

test('the axis fits the pane, never under the preset\'s minimum cell width (40 px an hour, 48 px a day in a week, 32 px a day in a month, 40 px a week)', () => {
  const fit = (preset: TimelinePreset, date: string, pane: number) => presetZoom(preset, presetRange(preset, at(date)), pane).pxPerDay;
  assert.deepEqual(presetZoom('month', presetRange('month', at('2026-02-10T00:00')), 2800), { name: 'month', rows: [{ unit: 'week' }, { unit: 'day' }], pxPerDay: 100 });
  assert.equal(fit('day', '2026-03-10T00:00', 2400), 2400);
  assert.equal(fit('week', '2026-03-10T00:00', 700), 100);
  assert.equal(fit('quarter', '2026-03-04T00:00', 1800), 20, '90 days');
  for (const [preset, floor] of [['day', 960], ['week', 48], ['month', 32], ['quarter', 40 / 7]] as const) {
    assert.equal(fit(preset, '2026-03-10T00:00', 300), floor, `${preset} narrow`);
    assert.equal(fit(preset, '2026-03-10T00:00', -160), floor, `${preset} a pane with no width`);
  }
});

test('quarter preset zoom has a month row over the week row', () => {
  const rows = (preset: TimelinePreset) => presetZoom(preset, presetRange(preset, at('2026-03-10T00:00')), 0).rows;
  assert.deepEqual(rows('quarter'), [{ unit: 'month' }, { unit: 'week' }]);
  assert.deepEqual(rows('month'), [{ unit: 'week' }, { unit: 'day' }], 'a week row over the day row');
  assert.deepEqual(rows('week'), [{ unit: 'day' }], 'one row');
  assert.deepEqual(rows('day'), [{ unit: 'hour' }], 'one row');
  // The month row draws on a calendar's months: the Persian quarter around 10 March 2026 is Dey, Bahman and Esfand 1404.
  const range = presetRange('quarter', at('2026-03-10T00:00'), 1, 'persian');
  const zoom = presetZoom('quarter', range, 0);
  const scale = timeScale({ start: (range.from / 60_000) as Minute, end: (range.to / 60_000) as Minute, zoom, calendarSystem: 'persian' });
  const months = cellsIn(scale, zoom.rows[0]!, 0, scaleWidth(scale)).map((c) => iso(c.start * 60_000).slice(0, 10));
  assert.deepEqual(months, ['2025-12-22', '2026-01-21', '2026-02-20']);
});

test('hour cells snap to 15 minutes; day cells and up to whole days', () => {
  assert.deepEqual(presetSnap('day'), { unit: 'minute', step: 15 });
  for (const p of ['week', 'month', 'quarter'] as const) assert.deepEqual(presetSnap(p), { unit: 'day' }, p);
});

test('with a calendarSystem the month and quarter presets show the bucketStart to bucketEnd cell of that calendar; day and week do not change', () => {
  const persian = { calendarSystem: 'persian' };
  for (const date of ['2026-03-10T09:00', '2026-03-21T00:00', '2026-03-20T23:59', '2025-09-22T12:00', '2028-02-29T00:00']) {
    for (const unit of ['month', 'quarter'] as const) {
      const r = presetRange(unit, at(date), 1, 'persian');
      assert.deepEqual([iso(r.from), iso(r.to)], [iso(bucketStart(unit, at(date), persian)), iso(bucketEnd(unit, at(date), persian))], `${unit} ${date}`);
    }
    for (const unit of ['day', 'week'] as const) assert.deepEqual(presetRange(unit, at(date), 1, 'persian'), presetRange(unit, at(date)), `${unit} ${date}`);
  }
  assert.deepEqual(span('month', '2026-03-10T09:00'), ['2026-03-01T00:00', '2026-04-01T00:00'], 'no calendarSystem is Gregorian');
  const esfand = presetRange('month', at('2026-03-10T09:00'), 1, 'persian');
  assert.deepEqual([iso(esfand.from), iso(esfand.to)], ['2026-02-20T00:00', '2026-03-21T00:00'], 'Esfand 1404');
});

test('with a calendarSystem previous and next go to the start of the month or quarter before or after', () => {
  const cases = [
    ['month', '2026-03-10T09:00', 1, '2026-03-21T00:00'],
    ['month', '2026-03-10T09:00', -1, '2026-01-21T00:00'],
    ['quarter', '2026-03-10T09:00', 1, '2026-03-21T00:00'],
    ['day', '2026-03-10T09:00', 1, '2026-03-11T09:00'],
  ] as const;
  for (const [preset, date, n, want] of cases) assert.equal(iso(shiftDate(preset, at(date), n, 'persian')), want, `${preset} ${date} ${n}`);
});

test('a calendar whose months are not always 1 to 12 has no quarter preset', () => {
  assert.deepEqual(presetsOf(undefined), PRESET_NAMES);
  for (const id of ['persian', 'japanese', 'islamic-umalqura']) assert.deepEqual(presetsOf(id), ['day', 'week', 'month', 'quarter'], id);
  for (const id of ['hebrew', 'chinese', 'dangi', 'ethiopic', 'coptic']) assert.deepEqual(presetsOf(id), ['day', 'week', 'month'], id);
});

test('the preset calendar is calendarSystem, else the locale default calendar; Gregorian is none; an id Intl does not know throws RangeError', () => {
  const cases = [
    [undefined, 'persian', 'persian'],
    ['en-US', undefined, undefined],
    ['en-US', 'gregory', undefined],
    ['en-US', 'iso8601', undefined],
    ['en-US', 'persian', 'persian'],
    ['en-US', 'islamicc', 'islamic-civil'],
    ['fa-IR', undefined, 'persian'],
    ['fa-IR', 'gregory', undefined],
    ['th-TH', undefined, 'buddhist'],
    ['he-IL-u-ca-hebrew', undefined, 'hebrew'],
  ] as const;
  for (const [locale, calendarSystem, want] of cases) assert.equal(presetCalendar({ ...(locale && { locale }), ...(calendarSystem && { calendarSystem }) }), want, `${locale} ${calendarSystem}`);
  for (const id of ['foo', 'x']) assert.throws(() => presetCalendar({ locale: 'en-US', calendarSystem: id }), RangeError, id);
});

test('hidden minutes leave the shown time to share the pane, never under the minimum cell, and a range with none shown fits as before', () => {
  const range = presetRange('week', at('2026-03-10T00:00'));
  assert.equal(presetZoom('week', range, 700, 2 * 1440).pxPerDay, 140);
  assert.equal(presetZoom('week', range, 100, 2 * 1440).pxPerDay, 48);
  assert.equal(presetZoom('week', range, 700, 7 * 1440).pxPerDay, 100);
});

test('the quarter preset shows a quarter of the fiscal year', () => {
  const days = (date: string, start: number) => {
    const r = presetRange('quarter', at(date), 1, undefined, start);
    return [r.from, r.to].map((t) => new Date(t).toISOString().slice(0, 10));
  };
  assert.deepEqual(days('2026-01-10T00:00', 2), ['2025-11-01', '2026-02-01']);
  assert.deepEqual(days('2026-02-10T00:00', 2), ['2026-02-01', '2026-05-01']);
  assert.deepEqual(days('2026-02-10T00:00', 1), ['2026-01-01', '2026-04-01']);
  assert.throws(() => presetCalendar({ locale: 'en-US', fiscalYearStart: 13 }), RangeError);
  assert.throws(() => presetCalendar({ calendarSystem: 'persian', fiscalYearStart: 4 }), RangeError);
});
