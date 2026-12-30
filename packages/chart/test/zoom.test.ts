import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WallRange } from '@flowact/recurrence';
import { epochMs, keyField, type WallTime } from '@flowact/time';
import { axisOf, type AxisOptions } from '../src/axis.ts';
import { brushRange, bucketCell, edgeView, panView, tickCell, zoomView } from '../src/zoom.ts';

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const wall = (iso: string): WallTime => Date.parse(`${iso}Z`) as WallTime;
const range = (from: string, to: string): WallRange => ({ from: wall(from), to: wall(to) });
const iso = (r: WallRange | null) => r && [new Date(r.from).toISOString().slice(0, 16), new Date(r.to).toISOString().slice(0, 16)];
const week = range('2026-03-02T00:00', '2026-03-09T00:00');

test('zooming scales the view around the anchor, keeps it in the extent and on whole minutes, and gives null at the extent', () => {
  assert.deepEqual(iso(zoomView(week, week, 0.5, wall('2026-03-05T12:00'), HOUR)), ['2026-03-03T18:00', '2026-03-07T06:00'], 'half the week around its middle');
  assert.deepEqual(iso(zoomView(week, week, 0.5, week.from, HOUR)), ['2026-03-02T00:00', '2026-03-05T12:00'], 'the anchor at the start stays at x 0');
  const day = range('2026-03-04T00:00', '2026-03-05T00:00');
  assert.deepEqual(iso(zoomView(day, week, 1 / 1000, wall('2026-03-04T10:00'), HOUR)), ['2026-03-04T09:35', '2026-03-04T10:35'], 'no narrower than min, the anchor at the same fraction');
  assert.deepEqual(iso(zoomView(day, week, 3, day.to, HOUR)), ['2026-03-02T00:00', '2026-03-05T00:00'], 'three days ending at the anchor');
  const last = range('2026-03-08T00:00', '2026-03-09T00:00');
  assert.deepEqual(iso(zoomView(last, week, 3, last.from, HOUR)), ['2026-03-06T00:00', '2026-03-09T00:00'], 'three days from the anchor, moved back into the extent');
  assert.equal(zoomView(day, week, 7, day.from, HOUR), null, 'the whole extent is no zoom');
  assert.equal(zoomView(week, week, 2, week.from, HOUR), null, 'zooming out past the extent');
  const odd = zoomView(week, week, 1 / 3, wall('2026-03-05T12:00'), HOUR)!;
  assert.ok(odd.from % MINUTE === 0 && odd.to % MINUTE === 0, `whole minutes: ${iso(odd)}`);
  assert.deepEqual(iso(zoomView(range('2026-03-08T00:00', '2026-03-10T00:00'), week, 1, wall('2026-03-08T00:00'), HOUR)), ['2026-03-07T00:00', '2026-03-09T00:00'], 'factor 1 moves a view that runs past a new extent back into it');
});

test('panning moves the view by whole minutes and stops at the extent edges; dragging an edge keeps the other one', () => {
  const day = range('2026-03-04T00:00', '2026-03-05T00:00');
  assert.deepEqual(iso(panView(day, week, 6 * HOUR + 20_000)), ['2026-03-04T06:00', '2026-03-05T06:00']);
  assert.deepEqual(iso(panView(day, week, -10 * DAY)), ['2026-03-02T00:00', '2026-03-03T00:00']);
  assert.deepEqual(iso(panView(day, week, 10 * DAY)), ['2026-03-08T00:00', '2026-03-09T00:00']);
  assert.deepEqual(iso(edgeView(day, week, 'from', wall('2026-03-03T07:00'), HOUR)), ['2026-03-03T07:00', '2026-03-05T00:00']);
  assert.deepEqual(iso(edgeView(day, week, 'to', wall('2026-03-04T00:10'), HOUR)), ['2026-03-04T00:00', '2026-03-04T01:00'], 'an edge stops min before the other');
  assert.deepEqual(iso(edgeView(day, week, 'from', wall('2026-02-01T00:00'), HOUR)), ['2026-03-02T00:00', '2026-03-05T00:00'], 'an edge stops at the extent');
  assert.equal(edgeView(range('2026-03-02T00:00', '2026-03-08T00:00'), week, 'to', wall('2026-03-10T00:00'), HOUR), null, 'both edges at the extent is no zoom');
});

test('a brush over change buckets runs from the start of the bucket at one end to the end of the bucket at the other, half-open', () => {
  const days = bucketCell('day', { weekStart: 1 });
  assert.deepEqual(iso(brushRange(wall('2026-03-08T01:20'), wall('2026-03-06T13:00'), days)), ['2026-03-06T00:00', '2026-03-09T00:00'], 'ends in either order');
  assert.deepEqual(iso(brushRange(wall('2026-03-08T00:00'), wall('2026-03-08T23:59'), days)), ['2026-03-08T00:00', '2026-03-09T00:00'], 'one day, the DST start day in America/New_York, is one wall-clock day');
  assert.deepEqual(iso(brushRange(wall('2026-03-04T10:00'), wall('2026-03-09T00:00'), days)), ['2026-03-04T00:00', '2026-03-10T00:00'], 'an end on an edge is in the bucket it starts');
  const weeks = bucketCell('week', { weekStart: 0 });
  assert.deepEqual(iso(brushRange(wall('2026-10-28T09:00'), wall('2026-11-03T09:00'), weeks)), ['2026-10-25T00:00', '2026-11-08T00:00'], 'Sunday weeks across the New York fall-back on Nov 1');
  const persian = bucketCell('month', { weekStart: 1, calendarSystem: 'persian' });
  assert.deepEqual(iso(brushRange(wall('2026-11-01T00:00'), wall('2026-12-01T00:00'), persian)), ['2026-10-23T00:00', '2026-12-22T00:00'], 'persian months: 1 Aban 1405 to 1 Dey 1405');
  const fmt = new Intl.DateTimeFormat('en-US', { calendar: 'persian', timeZone: 'UTC', day: 'numeric' });
  const r = brushRange(wall('2026-11-01T00:00'), wall('2026-12-01T00:00'), persian);
  assert.deepEqual([fmt.format(r.from), fmt.format(r.to)], ['1', '1'], 'both ends are day 1 of a persian month');
});

test('a brush over records snaps to the minor tick cells of the axis drawn, wall-clock hours on a DST day', () => {
  const at = keyField<{ readonly at: number }>('at', epochMs);
  const en: AxisOptions = { weekStart: 1, locale: 'en-US', calendarSystem: 'gregory' };
  const values = Array.from({ length: 23 }, (_, h) => at.read({ at: Date.parse('2026-03-08T00:30:00-05:00') + h * HOUR }, 'America/New_York')!);
  const axis = axisOf(values, 1200, en)!;
  const cell = tickCell(axis.minor);
  assert.deepEqual(iso(brushRange(wall('2026-03-08T01:20'), wall('2026-03-08T03:10'), cell)), ['2026-03-08T01:00', '2026-03-08T04:00'], 'the skipped 2 AM hour is a cell on the wall-clock axis');
  assert.deepEqual(iso(brushRange(axis.time(0), axis.time(1199.9), cell)), ['2026-03-08T00:00', '2026-03-09T00:00'], 'x 0 to the last px is the whole day');
  assert.equal(axis.time(axis.x(wall('2026-03-08T07:00'))), wall('2026-03-08T07:00'), 'time is the inverse of x on whole minutes');
  const zoomed = axisOf(values, 1200, en, range('2026-03-08T06:00', '2026-03-09T00:00'))!;
  assert.deepEqual(iso(brushRange(zoomed.time(10), zoomed.time(20), tickCell(zoomed.minor))), ['2026-03-08T06:00', '2026-03-08T07:00'], 'a zoomed axis has its own cells');
  const months = axisOf(values, 1200, en, range('2026-01-01T00:00', '2027-01-01T00:00'))!;
  assert.deepEqual(iso(brushRange(wall('2026-02-10T00:00'), wall('2026-03-01T00:00'), tickCell(months.minor))), ['2026-02-01T00:00', '2026-04-01T00:00'], 'month cells over a year');
});

test('the zoom functions take any values on the grid of 60,000 steps, such as categories one step each', () => {
  const cats = (from: number, to: number) => ({ from: from * MINUTE, to: to * MINUTE });
  const all = cats(0, 8);
  assert.deepEqual(zoomView(cats(2, 5), all, 0.5, 3.5 * MINUTE, MINUTE), cats(3, 5), 'two categories around the middle of three');
  assert.deepEqual(panView(cats(2, 4), all, 1.4 * MINUTE), cats(3, 5), 'a pan moves whole categories');
  assert.deepEqual(edgeView(cats(2, 4), all, 'from', 0.2 * MINUTE, MINUTE), cats(0, 4));
  assert.deepEqual(brushRange(1.3, 3.7, (v) => ({ from: Math.floor(v), to: Math.floor(v) + 1 })), { from: 1, to: 4 });
});
