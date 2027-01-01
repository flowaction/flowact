import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WallTime } from '@flowact/recurrence';
import { eventOccurrences, resourceRows, timeGrid, type EventFields, type EventSource, type Occurrence } from '@flowact/scheduler';
import { DAY, HOUR, MINUTE, at, fields, fmt, int, pick, prng, store, type Ev } from './helpers.ts';

interface Buffered extends Ev {
  readonly before?: number;
  readonly after?: number;
}

const buffered: EventFields<Buffered> = {
  ...(fields as EventFields<Buffered>),
  bufferBefore: (r) => r.before,
  bufferAfter: (r) => r.after,
};

const src = (events: Buffered[], zone?: string): EventSource<Buffered> => ({ records: store(events as Ev[]) as never, fields: buffered, ...(zone && { zone }) });

const held = (o: Occurrence) => `${String(o.id)} ${o.heldFrom === undefined ? '-' : fmt(o.heldFrom)} [${fmt(o.start)}..${fmt(o.end)}] ${o.heldTo === undefined ? '-' : fmt(o.heldTo)}`;

const occ = (id: string, start: number, end: number, before?: number, after?: number, allDay = false): Occurrence => ({
  id,
  start: start as WallTime,
  end: end as WallTime,
  allDay,
  ...(before !== undefined && { heldFrom: (start - before * MINUTE) as WallTime }),
  ...(after !== undefined && { heldTo: (end + after * MINUTE) as WallTime }),
});

test('a buffer widens the held span only, in minutes, and only where the record gives a usable one', () => {
  const got = eventOccurrences(
    src([
      { id: 'both', start: at('2027-01-04 09:00'), end: at('2027-01-04 10:00'), before: 30, after: 15 },
      { id: 'after-only', start: at('2027-01-04 11:00'), end: at('2027-01-04 12:00'), after: 7.6 },
      { id: 'none', start: at('2027-01-04 13:00'), end: at('2027-01-04 14:00') },
      { id: 'zero', start: at('2027-01-04 15:00'), end: at('2027-01-04 16:00'), before: 0, after: -5 },
      { id: 'unusable', start: at('2027-01-04 17:00'), end: at('2027-01-04 18:00'), before: Number.NaN, after: Number.POSITIVE_INFINITY },
      { id: 'point', start: at('2027-01-04 19:00'), end: at('2027-01-04 19:00'), before: 10, after: 10 },
      { id: 'all-day', start: at('2027-01-05'), end: at('2027-01-06'), before: 30, after: 30, allDay: true },
    ], 'UTC'),
    { from: at('2027-01-04'), to: at('2027-01-06') },
  );
  assert.deepEqual(got.map(held), [
    'both 2027-01-04 08:30 [2027-01-04 09:00..2027-01-04 10:00] 2027-01-04 10:15',
    'after-only - [2027-01-04 11:00..2027-01-04 12:00] 2027-01-04 12:08',
    'none - [2027-01-04 13:00..2027-01-04 14:00] -',
    'zero - [2027-01-04 15:00..2027-01-04 16:00] -',
    'unusable - [2027-01-04 17:00..2027-01-04 18:00] -',
    'point 2027-01-04 18:50 [2027-01-04 19:00..2027-01-04 19:00] 2027-01-04 19:10',
    'all-day - [2027-01-05 00:00..2027-01-06 00:00] -',
  ]);
});

test('a buffer is elapsed time: 30 minutes before 03:15 on the spring-forward day is 01:45', () => {
  const [spring, fall] = eventOccurrences(
    src([
      { id: 'spring', start: at('2027-03-14 03:15'), end: at('2027-03-14 04:00'), before: 30, after: 15 },
      { id: 'fall', start: at('2027-11-07 03:15'), end: at('2027-11-07 04:00'), before: 180 },
    ], 'America/New_York'),
    { from: at('2027-03-14'), to: at('2027-11-08') },
  );
  assert.equal(held(spring!), 'spring 2027-03-14 01:45 [2027-03-14 03:15..2027-03-14 04:00] 2027-03-14 04:15');
  // Three elapsed hours before 03:15 EST land on 01:15 EDT, the first of the two 01:15 wall clocks of that day.
  assert.equal(held(fall!), 'fall 2027-11-07 01:15 [2027-11-07 03:15..2027-11-07 04:00] -');
  const g = timeGrid([spring!], { start: at('2027-03-14'), days: 1 });
  assert.deepEqual(g.buffers![0]!.map((b) => `${b.side} ${fmt(b.start)}..${fmt(b.end)}`), ['before 2027-03-14 01:45..2027-03-14 03:15', 'after 2027-03-14 04:00..2027-03-14 04:15'], 'the strip starts at the wall clock the elapsed time lands on');
});

test('every instance of a series takes the series buffer; an exception record takes its own', () => {
  const got = eventOccurrences(
    src([
      { id: 's', start: at('2027-01-04 09:00'), end: at('2027-01-04 10:00'), rrule: 'FREQ=DAILY;COUNT=3', before: 30 },
      { id: 'x', start: at('2027-01-06 14:00'), end: at('2027-01-06 15:00'), rid: { series: 's', start: at('2027-01-06 09:00') }, before: 5, after: 45 },
    ], 'UTC'),
    { from: at('2027-01-04'), to: at('2027-01-07') },
  );
  assert.deepEqual(got.map(held), [
    's 2027-01-04 08:30 [2027-01-04 09:00..2027-01-04 10:00] -',
    's 2027-01-05 08:30 [2027-01-05 09:00..2027-01-05 10:00] -',
    'x 2027-01-06 13:55 [2027-01-06 14:00..2027-01-06 15:00] 2027-01-06 15:45',
  ]);
});

test('held: true also lists the events whose buffer alone reaches the window, series instances included', () => {
  const events: Buffered[] = [
    { id: 'next-day', start: at('2027-01-05 00:10'), end: at('2027-01-05 01:00'), before: 30 },
    { id: 'day-before', start: at('2027-01-03 23:00'), end: at('2027-01-03 23:30'), after: 45 },
    { id: 's', start: at('2027-01-05 00:20'), end: at('2027-01-05 01:00'), rrule: 'FREQ=DAILY;COUNT=2', before: 30 },
    { id: 'far', start: at('2027-01-05 09:00'), end: at('2027-01-05 10:00'), before: 30 },
  ];
  const day = { from: at('2027-01-04'), to: at('2027-01-05') };
  assert.deepEqual(eventOccurrences(src(events, 'UTC'), day).map((o) => o.id), []);
  assert.deepEqual(eventOccurrences(src(events, 'UTC'), day, { held: true }).map((o) => o.id), ['day-before', 'next-day', 's']);
});

test('without a buffer field the occurrences are the same objects as before, held or not', () => {
  const rand = prng(611);
  const events: Buffered[] = Array.from({ length: 200 }, (_, i) => {
    const start = (at('2027-01-04') + int(rand, 0, 96 * 7) * 15 * MINUTE) as WallTime;
    const end = (start + pick(rand, [0, 30, 90, 26 * 60]) * MINUTE) as WallTime;
    const kind = rand();
    if (kind < 0.2) return { id: `e${i}`, start, end, rrule: 'FREQ=DAILY;COUNT=4' };
    if (kind < 0.3) return { id: `e${i}`, start: (Math.floor(start / DAY) * DAY) as WallTime, end: (Math.floor(start / DAY) * DAY + DAY) as WallTime, allDay: true };
    return { id: `e${i}`, start, end };
  });
  const window = { from: at('2027-01-04'), to: at('2027-01-11') };
  const plain = eventOccurrences({ records: store(events as Ev[]), fields, zone: 'UTC' }, window);
  const withFields = eventOccurrences(src(events, 'UTC'), window);
  assert.deepEqual(withFields, plain);
  assert.deepEqual(eventOccurrences(src(events, 'UTC'), window, { held: true }), plain);
  assert.deepEqual(timeGrid(withFields, { start: at('2027-01-04'), days: 7, minDuration: 15 * MINUTE }), timeGrid(plain, { start: at('2027-01-04'), days: 7, minDuration: 15 * MINUTE }));
  const rows = { rows: 1, rowsOf: () => [0], x: (t: number) => (t - at('2027-01-04')) / MINUTE, width: 7 * 1440, minWidth: 12, maxLanes: 4 };
  assert.deepEqual(resourceRows(withFields, rows), resourceRows(plain, rows));
  assert.equal('buffers' in timeGrid(plain, { start: at('2027-01-04'), days: 7 }), false);
  assert.equal(resourceRows(plain, rows).some((r) => 'buffers' in r), false);
});

test('the time grid packs by the held span, so a strip never sits under another event box', () => {
  const day = at('2027-01-04');
  const plain = timeGrid([occ('a', at('2027-01-04 09:00'), at('2027-01-04 10:00')), occ('b', at('2027-01-04 10:10'), at('2027-01-04 11:00'))], { start: day, days: 1 });
  assert.deepEqual(plain.columns[0]!.map((i) => [i.occurrence.id, i.column, i.columns]), [['a', 0, 1], ['b', 0, 1]]);
  const g = timeGrid([occ('a', at('2027-01-04 09:00'), at('2027-01-04 10:00'), undefined, 15), occ('b', at('2027-01-04 10:10'), at('2027-01-04 11:00'), 15)], { start: day, days: 1 });
  assert.deepEqual(g.columns[0]!.map((i) => [i.occurrence.id, i.column, i.columns]), [['a', 0, 2], ['b', 1, 2]]);
  assert.deepEqual(g.buffers![0]!.map((b) => `${String(b.occurrence.id)} ${b.side} ${fmt(b.start)}..${fmt(b.end)} ${b.column}/${b.columns}`), [
    'a after 2027-01-04 10:00..2027-01-04 10:15 0/2',
    'b before 2027-01-04 09:55..2027-01-04 10:10 1/2',
  ]);
});

test('a buffer is cut at midnight, so a day it alone reaches still gets its strip', () => {
  const g = timeGrid([occ('night', at('2027-01-05 00:10'), at('2027-01-05 01:00'), 30, 90)], { start: at('2027-01-04'), days: 2 });
  assert.deepEqual(g.columns.map((day) => day.map((i) => i.occurrence.id)), [[], ['night']]);
  assert.deepEqual(g.buffers!.map((day) => day.map((b) => `${b.side} ${fmt(b.start)}..${fmt(b.end)}`)), [
    ['before 2027-01-04 23:40..2027-01-05 00:00'],
    ['before 2027-01-05 00:00..2027-01-05 00:10', 'after 2027-01-05 01:00..2027-01-05 02:30'],
  ]);
});

test('a buffer outside the shown hours is not drawn, and the part inside them is', () => {
  const hours = { from: 9, to: 18 };
  const g = timeGrid([occ('morning', at('2027-01-04 09:00'), at('2027-01-04 10:00'), 30, 60), occ('evening', at('2027-01-04 17:30'), at('2027-01-04 18:00'), 45, 60)], { start: at('2027-01-04'), days: 1, hours });
  assert.deepEqual(g.buffers![0]!.map((b) => `${String(b.occurrence.id)} ${b.side} ${fmt(b.start)}..${fmt(b.end)}`), [
    'morning after 2027-01-04 10:00..2027-01-04 11:00',
    'evening before 2027-01-04 16:45..2027-01-04 17:30',
  ]);
});

test('a "+K" stands in for the events it hides, so their strips are not drawn', () => {
  const start = at('2027-01-04 09:00');
  const occs = ['a', 'b', 'c'].map((id, i) => occ(id, start + i * MINUTE, start + HOUR, 20, 20));
  const g = timeGrid(occs, { start: at('2027-01-04'), days: 1, maxColumns: 2 });
  assert.deepEqual(g.columns[0]!.map((i) => i.occurrence.id), ['a']);
  assert.deepEqual(g.more[0]!.map((m) => m.items.map((i) => i.occurrence.id)), [['b', 'c']]);
  assert.deepEqual(g.buffers![0]!.map((b) => `${String(b.occurrence.id)} ${b.side}`), ['a before', 'a after']);
});

test('resource rows pack by the held span and give each drawn event its strips in px', () => {
  const x = (t: number) => (t - at('2027-01-04')) / MINUTE;
  const rows = resourceRows(
    [occ('a', at('2027-01-04 09:00'), at('2027-01-04 10:00'), undefined, 15), occ('b', at('2027-01-04 10:10'), at('2027-01-04 11:00'), 15), occ('trip', at('2027-01-04 00:00'), at('2027-01-06 00:00'), 60)],
    { rows: 1, rowsOf: () => [0], x, width: 1440, minWidth: 12, maxLanes: 4 },
  );
  const row = rows[0]!;
  assert.deepEqual(row.items.map((i) => [i.occurrence.id, i.lane, i.x, i.width]), [['trip', 0, 0, 1440], ['a', 1, 540, 60], ['b', 2, 610, 50]]);
  // The two-day event holds an hour before itself but shows no strip: only a timed event shorter than a day does.
  assert.deepEqual(row.buffers!.map((b) => [b.occurrence.id, b.side, b.x, b.width]), [['a', 'after', 600, 15], ['b', 'before', 595, 15]]);
});

test('a row draws no box for an event only whose buffer reaches it, and a "+K" does not count it', () => {
  const x = (t: number) => (t - at('2027-01-04')) / MINUTE;
  const opts = { rows: 1, rowsOf: () => [0], x, width: 1440, minWidth: 12, maxLanes: 1 };
  const after = occ('yesterday', at('2027-01-03 22:00'), at('2027-01-03 23:00'), undefined, 90);
  const before = occ('tomorrow', at('2027-01-05 00:10'), at('2027-01-05 01:00'), 30);
  const row = resourceRows([after, before], { ...opts, maxLanes: 4 })[0]!;
  assert.deepEqual(row.items, [], 'neither event is in the window');
  assert.deepEqual(row.buffers!.map((b) => [b.occurrence.id, b.side, b.x, b.width]), [['yesterday', 'after', 0, 30], ['tomorrow', 'before', 1420, 20]]);
  // The held time takes the only lane and keeps its strip; the event behind it goes to a "+K" that lists it alone.
  const capped = resourceRows([after, occ('a', at('2027-01-04 00:00'), at('2027-01-04 00:20'))], opts)[0]!;
  assert.deepEqual(capped.items, []);
  assert.deepEqual(capped.more.map((m) => [m.items.map((o) => o.id), m.x, m.width]), [[['a'], 0, 20]]);
  assert.deepEqual(capped.buffers!.map((b) => [b.occurrence.id, b.side, b.x, b.width]), [['yesterday', 'after', 0, 30]]);
});
