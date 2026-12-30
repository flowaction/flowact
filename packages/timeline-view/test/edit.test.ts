import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WorkCalendar, type Minute } from '@flowact/scheduling';
import { epochMs, isoDate, isoDateTime, isoLocalDateTime, keyField } from '@flowact/time';
import { dragStep, IDLE, timeScale, type ItemDragMode, type UnitStep } from '@flowact/timeline';
import { dropSpan, itemGrab, stepSpan, undatedTimes, writeSpan } from '../src/edit.ts';
import { itemTimes, type Item, type TimelineFields } from '../src/layout.ts';

const DAY = 1440;
const at = (iso: string): Minute => (Date.parse(`${iso}Z`) / 60_000) as Minute;
const iso = (m: number): string => new Date(m * 60_000).toISOString().slice(0, 16);

interface Rec {
  readonly id: string;
  readonly start?: string;
  readonly end?: string;
  readonly other?: number;
}
const dated: TimelineFields<Rec> = { start: keyField('start', isoDate), end: keyField('end', isoDate) };
const timed: TimelineFields<Rec> = { start: keyField('start', isoDateTime), end: keyField('end', isoDateTime) };

/** 1 px per minute from 2026-03-01, so a pointer travel in px is minutes. */
const scale = timeScale({ start: at('2026-03-01T00:00'), end: at('2026-04-01T00:00'), zoom: { name: 'test', rows: [{ unit: 'day' }], pxPerDay: DAY } });

/** The span a pointer drag of `[start, end)` by `mode` over `dx` minutes proposes under `snap`. */
function drag(start: string, end: string, mode: ItemDragMode, dx: number, snap: UnitStep): [string, string] {
  const item: Item<unknown> = { id: 'a', record: {}, lane: 0, times: { start: at(start), end: at(end), shape: 'bar', dateOnly: false } };
  const grab = itemGrab(item, mode, snap);
  const config = { scale, snap };
  let s = dragStep(IDLE, { type: 'down', x: 0, y: 0, grab }, config);
  s = dragStep(s, { type: 'move', x: dx, y: 0 }, config);
  assert.equal(s.kind, 'dragging');
  if (s.kind !== 'dragging' || s.preview.kind !== 'item') throw new Error('no item preview');
  const span = dropSpan(item.times, mode, snap, grab, s.preview);
  return [iso(span.start), iso(span.end)];
}

const quarter: UnitStep = { unit: 'minute', step: 15 };
const day: UnitStep = { unit: 'day' };

test('hour cells snap the moved edge to the nearest 15 minutes; a move keeps the length', () => {
  assert.deepEqual(drag('2026-03-05T10:07', '2026-03-05T11:07', 'move', 20, quarter), ['2026-03-05T10:30', '2026-03-05T11:30']);
  assert.deepEqual(drag('2026-03-05T10:00', '2026-03-05T11:00', 'resize-end', 55, quarter), ['2026-03-05T10:00', '2026-03-05T12:00']);
  assert.deepEqual(drag('2026-03-05T10:00', '2026-03-05T11:00', 'resize-start', -38, quarter), ['2026-03-05T09:15', '2026-03-05T11:00']);
});

test('hour cells: a resize past the other end stops one snap step from it', () => {
  assert.deepEqual(drag('2026-03-05T10:00', '2026-03-05T12:00', 'resize-end', -300, quarter), ['2026-03-05T10:00', '2026-03-05T10:15']);
  assert.deepEqual(drag('2026-03-05T10:00', '2026-03-05T12:00', 'resize-start', 300, quarter), ['2026-03-05T11:45', '2026-03-05T12:00']);
});

test('day cells move by whole days and keep the time of day', () => {
  assert.deepEqual(drag('2026-03-05T00:00', '2026-03-06T00:00', 'move', DAY, day), ['2026-03-06T00:00', '2026-03-07T00:00']);
  assert.deepEqual(drag('2026-03-05T09:30', '2026-03-06T11:00', 'move', 1.4 * DAY, day), ['2026-03-06T09:30', '2026-03-07T11:00']);
  assert.deepEqual(drag('2026-03-05T09:30', '2026-03-06T11:00', 'move', -2.6 * DAY, day), ['2026-03-02T09:30', '2026-03-03T11:00']);
  assert.deepEqual(drag('2026-03-05T09:30', '2026-03-06T11:00', 'resize-end', 2 * DAY, day), ['2026-03-05T09:30', '2026-03-08T11:00'], 'a resize moves the dragged edge by days');
  assert.deepEqual(drag('2026-03-05T09:30', '2026-03-06T11:00', 'resize-start', -DAY, day), ['2026-03-04T09:30', '2026-03-06T11:00']);
});

test('day cells: a resize past the other end leaves at least a day, keeping the time of day; a shorter item does not shrink', () => {
  assert.deepEqual(drag('2026-03-05T00:00', '2026-03-06T00:00', 'resize-end', -2.5 * DAY, day), ['2026-03-05T00:00', '2026-03-06T00:00'], 'end = start + a day');
  assert.deepEqual(drag('2026-03-05T00:00', '2026-03-10T00:00', 'resize-end', -9 * DAY, day), ['2026-03-05T00:00', '2026-03-06T00:00']);
  assert.deepEqual(drag('2026-03-05T00:00', '2026-03-10T00:00', 'resize-start', 9 * DAY, day), ['2026-03-09T00:00', '2026-03-10T00:00']);
  assert.deepEqual(drag('2026-03-05T09:00', '2026-03-08T15:00', 'resize-end', -5 * DAY, day), ['2026-03-05T09:00', '2026-03-06T15:00'], 'the end keeps 15:00: the first such end a day past the start');
  assert.deepEqual(drag('2026-03-05T09:00', '2026-03-05T17:00', 'resize-end', -DAY, day), ['2026-03-05T09:00', '2026-03-05T17:00'], 'eight hours: no shorter');
  assert.deepEqual(drag('2026-03-05T09:00', '2026-03-05T17:00', 'resize-end', DAY, day), ['2026-03-05T09:00', '2026-03-06T17:00'], 'but it grows');
});

test('writeSpan writes only the fields the span changes, in their notation; one-value and reversed records write one field', () => {
  const r: Rec = { id: 'a', start: '2026-03-05', end: '2026-03-06', other: 1 };
  assert.deepEqual(writeSpan(dated, 'UTC', r, { start: at('2026-03-06T00:00'), end: at('2026-03-08T00:00') }), { ...r, start: '2026-03-06', end: '2026-03-07' }, 'date-only, inclusive end');
  assert.deepEqual(writeSpan(dated, 'UTC', r, { start: at('2026-03-05T00:00'), end: at('2026-03-09T00:00') }), { ...r, end: '2026-03-08' }, 'start unchanged: not written');
  assert.equal(writeSpan(dated, 'UTC', r, { start: at('2026-03-05T00:00'), end: at('2026-03-07T00:00') }), r, 'nothing changes: the record itself');
  assert.deepEqual(writeSpan({ ...dated, endInclusive: false }, 'UTC', r, { start: at('2026-03-05T00:00'), end: at('2026-03-09T00:00') }), { ...r, end: '2026-03-09' }, 'exclusive end');

  const t: Rec = { id: 't', start: '2026-03-05T09:30:00+09:00', end: '2026-03-05T11:00:00+09:00' };
  assert.deepEqual(writeSpan(timed, 'Asia/Tokyo', t, { start: at('2026-03-06T09:30'), end: at('2026-03-06T11:00') }), { ...t, start: '2026-03-06T09:30:00+09:00', end: '2026-03-06T11:00:00+09:00' }, 'wall minutes in the view zone');

  const due: Rec = { id: 'd', end: '2026-03-05' };
  assert.deepEqual(writeSpan(dated, 'UTC', due, { start: at('2026-03-06T00:00'), end: at('2026-03-07T00:00') }), { id: 'd', end: '2026-03-06' }, 'end only: the end');
  const begins: Rec = { id: 'b', start: '2026-03-05' };
  assert.deepEqual(writeSpan(dated, 'UTC', begins, { start: at('2026-03-06T00:00'), end: at('2026-03-07T00:00') }), { id: 'b', start: '2026-03-06' }, 'start only: the start');
  assert.deepEqual(writeSpan({ start: dated.start }, 'UTC', begins, { start: at('2026-03-06T00:00'), end: at('2026-03-07T00:00') }), { id: 'b', start: '2026-03-06' }, 'no end field');
  const reversed: Rec = { id: 'r', start: '2026-03-05', end: '2026-03-01' };
  const times = itemTimes(dated, 'UTC')(reversed)!;
  assert.deepEqual(writeSpan(dated, 'UTC', reversed, { start: (times.start + DAY) as Minute, end: (times.end + DAY) as Minute }), { ...reversed, start: '2026-03-06' }, 'drawn as its start: the end stays');
});

test('an undated record dropped at a minute starts at the snap cell there and lasts defaultDuration wall minutes, or is one value without an end field', () => {
  const show = (t: ReturnType<typeof undatedTimes>) => [iso(t.start), iso(t.end), t.shape, t.dateOnly];
  assert.deepEqual(show(undatedTimes(timed, at('2026-03-06T06:22'), quarter, 1440)), ['2026-03-06T06:15', '2026-03-07T06:15', 'bar', false], '06:22 under a 15-minute snap starts at 06:15');
  assert.deepEqual(show(undatedTimes(dated, at('2026-03-12T17:40'), day, 1440)), ['2026-03-12T00:00', '2026-03-13T00:00', 'bar', true], 'day cells: the day under the pointer');
  assert.deepEqual(show(undatedTimes(timed, at('2026-03-12T17:40'), day, 0)), ['2026-03-12T00:00', '2026-03-12T00:00', 'milestone', false]);
  assert.deepEqual(show(undatedTimes({ start: dated.start }, at('2026-03-12T17:40'), day, 600)), ['2026-03-12T00:00', '2026-03-13T00:00', 'point', true], 'no end field: one date, a day');
  assert.deepEqual(show(undatedTimes({ start: timed.start }, at('2026-03-12T17:40'), day, 600)), ['2026-03-12T00:00', '2026-03-12T00:00', 'point', false]);
});

test('with a calendar, an undated drop starts at the next working minute from its snap cell and ends at the working end at or before start + defaultDuration', () => {
  const hours = [[540, 1020]] as const;
  const calendar = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []] });
  const show = (t: ReturnType<typeof undatedTimes>) => [iso(t.start), iso(t.end), t.shape, t.dateOnly];
  assert.deepEqual(show(undatedTimes(timed, at('2026-03-06T06:22'), quarter, 60, calendar)), ['2026-03-06T09:00', '2026-03-06T10:00', 'bar', false], 'before work: the start goes forward to 09:00');
  assert.deepEqual(show(undatedTimes(timed, at('2026-03-11T16:40'), quarter, 60, calendar)), ['2026-03-11T16:30', '2026-03-11T17:00', 'bar', false], 'past the working end: the end goes back to 17:00');
  assert.deepEqual(show(undatedTimes(timed, at('2026-03-06T16:00'), quarter, 1440, calendar)), ['2026-03-06T16:00', '2026-03-06T17:00', 'bar', false], 'a Saturday end goes back to Friday 17:00');
  assert.deepEqual(show(undatedTimes(timed, at('2026-03-07T17:40'), day, 1440, calendar)), ['2026-03-09T09:00', '2026-03-09T17:00', 'bar', false], 'a Saturday cell starts on Monday');
  assert.deepEqual(show(undatedTimes(timed, at('2026-03-07T17:40'), day, 0, calendar)), ['2026-03-09T09:00', '2026-03-09T09:00', 'milestone', false], 'no length: the end is the start');
  assert.deepEqual(show(undatedTimes({ start: dated.start }, at('2026-03-08T12:00'), day, 600, calendar)), ['2026-03-09T09:00', '2026-03-10T09:00', 'point', true], 'no end field: one value from the working start');
  assert.deepEqual(show(undatedTimes(timed, at('2026-03-11T10:07'), quarter, 60, calendar)), show(undatedTimes(timed, at('2026-03-11T10:07'), quarter, 60)), 'inside working time the calendar changes nothing');
});

test('writeSpan on a record with no times writes only its empty time fields, in each field\'s notation', () => {
  const keys = (a: object, b: object) => Object.keys({ ...a, ...b }).filter((k) => (a as Record<string, unknown>)[k] !== (b as Record<string, unknown>)[k]).sort();
  const u: Rec = { id: 'u', other: 1 };
  const span = { start: at('2026-03-12T00:00'), end: at('2026-03-13T00:00') };
  const d = writeSpan(dated, 'UTC', u, span);
  assert.deepEqual([d, keys(u, d)], [{ ...u, start: '2026-03-12', end: '2026-03-12' }, ['end', 'start']], 'date-only fields: one day, the end inclusive');
  assert.deepEqual(writeSpan({ ...dated, endInclusive: false }, 'UTC', u, span), { ...u, start: '2026-03-12', end: '2026-03-13' }, 'exclusive end');
  const t = writeSpan(timed, 'Asia/Tokyo', u, { start: at('2026-03-12T06:15'), end: at('2026-03-13T06:15') });
  assert.deepEqual(t, { ...u, start: '2026-03-12T06:15:00+09:00', end: '2026-03-13T06:15:00+09:00' }, 'wall minutes in the view zone');
  const s = writeSpan({ start: dated.start }, 'UTC', u, span);
  assert.deepEqual([s, keys(u, s)], [{ ...u, start: '2026-03-12' }, ['start']], 'no end field: the start only');
  const nulls: Rec = { id: 'n', start: null as never, end: null as never, other: 2 };
  assert.deepEqual(writeSpan(dated, 'UTC', nulls, span), { ...nulls, start: '2026-03-12', end: '2026-03-12' }, 'null values are empty too');
  const garbage: Rec = { id: 'g', start: 'garbage', other: 3 };
  assert.equal(itemTimes(dated, 'UTC')(garbage), undefined, 'an unreadable start counts as no dates');
  assert.deepEqual(writeSpan(dated, 'UTC', garbage, span), { ...garbage, start: '2026-03-12', end: '2026-03-12' }, 'and a drop overwrites it');
});

test('a keyboard step moves the span one snap step; with one edge it moves that edge and keeps one step of length', () => {
  const span = (start: string, end: string) => ({ start: at(start), end: at(end) });
  const show = (s: ReturnType<typeof stepSpan>) => s && [iso(s.start), iso(s.end)];
  assert.deepEqual(show(stepSpan(span('2026-03-05T09:30', '2026-03-06T11:00'), day, 1, 'both')), ['2026-03-06T09:30', '2026-03-07T11:00'], 'a day, the time of day kept');
  assert.deepEqual(show(stepSpan(span('2026-03-05T10:07', '2026-03-05T11:07'), quarter, -1, 'both')), ['2026-03-05T09:52', '2026-03-05T10:52']);
  assert.deepEqual(show(stepSpan(span('2026-03-05T00:00', '2026-03-07T00:00'), day, -1, 'end')), ['2026-03-05T00:00', '2026-03-06T00:00']);
  assert.equal(stepSpan(span('2026-03-05T00:00', '2026-03-06T00:00'), day, -1, 'end'), undefined, 'one day left: no shorter');
  assert.equal(stepSpan(span('2026-03-05T09:00', '2026-03-05T17:00'), day, -1, 'end'), undefined, 'eight hours under day cells: no shorter');
  assert.deepEqual(show(stepSpan(span('2026-03-05T09:00', '2026-03-05T17:00'), day, 1, 'end')), ['2026-03-05T09:00', '2026-03-06T17:00'], 'but it grows');
  assert.deepEqual(show(stepSpan(span('2026-03-05T10:00', '2026-03-05T10:30'), quarter, -1, 'end')), ['2026-03-05T10:00', '2026-03-05T10:15']);
  assert.equal(stepSpan(span('2026-03-05T10:00', '2026-03-05T10:15'), quarter, -1, 'end'), undefined);
  assert.deepEqual(show(stepSpan(span('2026-03-05T00:00', '2026-03-07T00:00'), day, 1, 'start')), ['2026-03-06T00:00', '2026-03-07T00:00'], 'start only');
  assert.equal(stepSpan(span('2026-03-06T00:00', '2026-03-07T00:00'), day, 1, 'start'), undefined, 'one day left: no later start');
  assert.equal(stepSpan(span('2026-03-05T09:00', '2026-03-05T17:00'), day, 1, 'start'), undefined, 'eight hours under day cells: no later start');
  assert.deepEqual(show(stepSpan(span('2026-03-05T09:00', '2026-03-05T17:00'), day, -1, 'start')), ['2026-03-04T09:00', '2026-03-05T17:00'], 'but it starts earlier');
  assert.deepEqual(show(stepSpan(span('2026-03-05T10:00', '2026-03-05T10:30'), quarter, 1, 'start')), ['2026-03-05T10:15', '2026-03-05T10:30']);
  assert.equal(stepSpan(span('2026-03-05T10:00', '2026-03-05T10:15'), quarter, 1, 'start'), undefined);
});

test('writeSpan keeps each notation across the DST change: epoch ms as a number or a digit string, a floating or record zone wall clock, a one-value range', () => {
  type Raw = Record<string, unknown>;
  const NY = 'America/New_York';
  const ms = (iso: string) => Date.parse(iso);
  const span = (start: string, end: string) => ({ start: at(start), end: at(end) });
  const epoch: TimelineFields<Raw> = { start: keyField('start', epochMs), end: keyField('end', epochMs) };
  const n = { id: 'n', start: ms('2026-03-07T09:30:00-05:00'), end: ms('2026-03-07T11:00:00-05:00'), other: 1 };
  assert.deepEqual(writeSpan(epoch, NY, n, span('2026-03-08T09:30', '2026-03-08T11:00')), { ...n, start: ms('2026-03-08T09:30:00-04:00'), end: ms('2026-03-08T11:00:00-04:00') }, 'a number stays a number');
  const s = { ...n, start: String(n.start), end: String(n.end) };
  assert.deepEqual(writeSpan(epoch, NY, s, span('2026-03-08T09:30', '2026-03-08T11:00')), { ...s, start: String(ms('2026-03-08T09:30:00-04:00')), end: String(ms('2026-03-08T11:00:00-04:00')) }, 'a digit string stays one');

  const local: TimelineFields<Raw> = { start: keyField('start', isoLocalDateTime, { zone: 'tz' }), end: keyField('end', isoLocalDateTime, { zone: 'tz' }) };
  const f = { id: 'f', start: '2026-03-07T02:30', end: '2026-03-07T04:00' };
  assert.deepEqual(writeSpan(local, NY, f, span('2026-03-08T02:30', '2026-03-08T04:00')), { ...f, start: '2026-03-08T02:30', end: '2026-03-08T04:00' }, 'floating: the wall clock, no offset, though 02:30 does not occur in New York that day');
  const z = { id: 'z', start: '2026-03-10T09:30:00', end: '2026-03-10T11:00:00', tz: 'Asia/Seoul' };
  assert.deepEqual(writeSpan(local, NY, z, span('2026-03-10T20:30', '2026-03-10T22:00')), { ...z, start: '2026-03-11T09:30:00', end: '2026-03-11T11:00:00' }, 'record zone: the Seoul wall clock of the New York wall time, seconds kept');

  const range: TimelineFields<Raw> = { start: keyField(['span', 'from'], isoDate), end: keyField(['span', 'to'], isoDate) };
  const r = { id: 'r', span: { from: '2026-03-05', to: '2026-03-06', note: 'kept' }, other: 1 };
  assert.deepEqual(writeSpan(range, NY, r, span('2026-03-06T00:00', '2026-03-08T00:00')), { ...r, span: { from: '2026-03-06', to: '2026-03-07', note: 'kept' } }, 'one value: both keys, the rest of it kept');
});
