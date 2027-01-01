import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';
import { editOccurrence, eventOccurrences, type EventFields, type EventSource, type EventWrite, type EventWriter, type Occurrence, type RecurrenceId } from '@flowact/scheduler';
import { isoDate, isoDateTime, isoLocalDateTime, keyField, type TimeField } from '@flowact/time';
import { eventTimes } from '../src/times.ts';
import { DAY, HOUR, at, fmt } from './helpers.ts';

interface Rec {
  readonly id: string;
  readonly start?: string | null;
  readonly end?: string | null;
  readonly rrule?: string;
  readonly rid?: RecurrenceId;
}

const dated: EventFields<Rec> = { start: keyField('start', isoDate), end: keyField('end', isoDate) };
const timed: EventFields<Rec> = { start: keyField('start', isoDateTime), end: keyField('end', isoDateTime), rrule: (r) => r.rrule, recurrenceId: (r) => r.rid };

/** Writes the non-time fields and keeps each call, so a test sees that times never reach it. */
function writer(): EventWriter<Rec> & { readonly calls: EventWrite[] } {
  const calls: EventWrite[] = [];
  let next = 0;
  return {
    calls,
    newId: () => `n${next++}`,
    write(r, f) {
      calls.push(f);
      const out: Record<string, unknown> = { ...r };
      for (const [k, v] of Object.entries({ id: f.id, rrule: f.rrule, rid: f.recurrenceId })) {
        if (v === null) delete out[k];
        else if (v !== undefined) out[k] = v;
      }
      return out as unknown as Rec;
    },
  };
}

const sourceOf = (records: Rec[], fields: EventFields<Rec>, zone: string): EventSource<Rec> => ({ records: createStore<Rec>({ getId: (r) => r.id, records }), fields, zone });
const all = (src: EventSource<Rec>) => eventOccurrences(src, { from: at('2026-01-01'), to: at('2027-01-01') });
const show = (os: readonly Occurrence[]) => os.map((o) => `${String(o.id)} ${fmt(o.start)}..${fmt(o.end)}${o.allDay ? ' all-day' : ''}`);
const wall = (text: string) => at(text) as number;

test('date-only fields: an all-day event from the start day through the end day, the same wall date in every zone', () => {
  const recs: Rec[] = [
    { id: 'a', start: '2026-11-16', end: '2026-11-18' },
    { id: 'one', start: '2026-11-20', end: '2026-11-20' },
  ];
  for (const zone of ['Pacific/Kiritimati', 'UTC', 'America/Adak']) {
    assert.deepEqual(show(all(sourceOf(recs, dated, zone))), ['a 2026-11-16 00:00..2026-11-19 00:00 all-day', 'one 2026-11-20 00:00..2026-11-21 00:00 all-day'], zone);
  }
});

test('a record with one readable date is a one-day all-day event on that date; one with none is not on the calendar', () => {
  const recs: Rec[] = [
    { id: 'due', start: null, end: '2026-11-16' },
    { id: 'begins', start: '2026-11-17' },
    { id: 'bad-start', start: 'soon', end: '2026-11-18' },
    { id: 'none', start: null, end: null },
    { id: 'unreadable', start: 'soon', end: 'later' },
  ];
  assert.deepEqual(show(all(sourceOf(recs, dated, 'UTC'))), ['due 2026-11-16 00:00..2026-11-17 00:00 all-day', 'begins 2026-11-17 00:00..2026-11-18 00:00 all-day', 'bad-start 2026-11-18 00:00..2026-11-19 00:00 all-day']);
  assert.deepEqual(all(sourceOf(recs, dated, 'UTC')).map((o) => [o.id, o.single]), [['due', 'end'], ['begins', 'start'], ['bad-start', 'end']]);
  const exclusive = all(sourceOf([{ id: 'due', end: '2026-11-16' }], { ...dated, endInclusive: false }, 'UTC'));
  assert.deepEqual(show(exclusive), ['due 2026-11-15 00:00..2026-11-16 00:00 all-day'], 'endInclusive false: the event ends at the end date');
});

test('a record with one readable date-time is a zero-length timed event at that time', () => {
  const recs: Rec[] = [
    { id: 'due', end: '2026-11-16T09:30:00Z' },
    { id: 'begins', start: '2026-11-17T14:00:00Z', end: '' },
  ];
  assert.deepEqual(show(all(sourceOf(recs, timed, 'UTC'))), ['due 2026-11-16 09:30..2026-11-16 09:30', 'begins 2026-11-17 14:00..2026-11-17 14:00']);
});

test('moving a one-date record writes only the field it has and never fills the empty one', () => {
  const w = writer();
  const day = eventTimes(sourceOf([], dated, 'Asia/Tokyo'));
  const due: Rec = { id: 'due', start: null, end: '2026-11-16' };
  const t = day.read(due)!;
  assert.deepEqual(day.write(due, { start: (t.start + 2 * DAY) as WallTime, end: (t.end + 2 * DAY) as WallTime }, w), { id: 'due', start: null, end: '2026-11-18' });
  assert.equal(day.write(due, { start: (t.start - DAY) as WallTime }, w), due, 'a new start alone writes nothing');
  const begins: Rec = { id: 'b', start: '2026-11-17' };
  const b = day.read(begins)!;
  assert.deepEqual(day.write(begins, { start: (b.start + DAY) as WallTime, end: (b.end + DAY) as WallTime }, w), { id: 'b', start: '2026-11-18' });
  assert.equal(day.write(begins, { end: (b.end + 3 * DAY) as WallTime }, w), begins, 'a new end alone writes nothing');
  const slot = eventTimes(sourceOf([], timed, 'UTC'));
  const at9: Rec = { id: 't', end: '2026-11-16T09:30:00Z' };
  const s = slot.read(at9)!;
  assert.deepEqual(slot.write(at9, { start: (s.start + HOUR) as WallTime, end: (s.end + HOUR) as WallTime }, w), { id: 't', end: '2026-11-16T10:30:00Z' });
  assert.deepEqual(w.calls, [], 'no time reaches the writer');
});

test('an offset instant reads as the wall time of the zone', () => {
  const recs: Rec[] = [{ id: 'm', start: '2026-03-07T15:00:00.000+0000', end: '2026-03-07T16:30:00.000+0000' }];
  assert.deepEqual(show(all(sourceOf(recs, timed, 'Asia/Seoul'))), ['m 2026-03-08 00:00..2026-03-08 01:30']);
  assert.deepEqual(show(all(sourceOf(recs, timed, 'America/New_York'))), ['m 2026-03-07 10:00..2026-03-07 11:30']);
});

test('writes go through the fields, only for the times that changed, in the notation of the old value', () => {
  const r: Rec = { id: 'm', start: '2026-03-07T15:00:00.000+0000', end: '2026-03-07T16:30:00.000+0000' };
  const w = writer();
  const ny = eventTimes(sourceOf([], timed, 'America/New_York'));
  const t = ny.read(r)!;
  assert.equal(ny.write(r, { start: t.start, end: t.end }, w), r, 'same times: the same record');
  // A day later in New York wall time crosses the DST start: the wall stays 10:00 and the offset is New York's at the new instant.
  assert.deepEqual(ny.write(r, { start: (t.start + DAY) as WallTime, end: (t.end + DAY) as WallTime }, w), { id: 'm', start: '2026-03-08T10:00:00.000-0400', end: '2026-03-08T11:30:00.000-0400' });
  assert.deepEqual(ny.write(r, { end: (t.end + HOUR) as WallTime }, w), { ...r, end: '2026-03-07T12:30:00.000-0500' }, 'a resize leaves the start as it was');
  assert.deepEqual(w.calls, [], 'no time reaches the writer');
});

test('the same instant reads as a different wall in each zone and writes back to that instant', () => {
  const r: Rec = { id: 'm', start: '2026-11-01T05:30:00Z', end: '2026-11-01T06:30:00Z' };
  const other: Rec = { ...r, start: '2026-01-01T00:00:00Z' };
  const walls = ['America/New_York', 'Europe/London', 'Asia/Kolkata'].map((zone) => {
    const times = eventTimes(sourceOf([], timed, zone));
    const t = times.read(r)!;
    assert.equal(times.write(other, { start: t.start }, writer()).start, r.start, zone);
    return fmt(t.start);
  });
  assert.deepEqual(walls, ['2026-11-01 01:30', '2026-11-01 05:30', '2026-11-01 11:00']);
});

test('floating date-times read as written in every zone and write the moved wall time without an offset, seconds as they were', () => {
  const floating: EventFields<Rec> = { start: keyField('start', isoLocalDateTime), end: keyField('end', isoLocalDateTime) };
  const r: Rec = { id: 'f', start: '2026-03-07T09:00', end: '2026-03-07T10:30:00' };
  for (const zone of ['Asia/Seoul', 'America/New_York']) {
    const times = eventTimes(sourceOf([], floating, zone));
    const t = times.read(r)!;
    assert.deepEqual([fmt(t.start), fmt(t.end)], ['2026-03-07 09:00', '2026-03-07 10:30'], zone);
    // A day later crosses the New York DST start; a floating time has no offset to change.
    assert.deepEqual(times.write(r, { start: (t.start + DAY) as WallTime, end: (t.end + DAY) as WallTime }, writer()), { id: 'f', start: '2026-03-08T09:00', end: '2026-03-08T10:30:00' }, zone);
  }
});

test('date-only writes: the start day, and the inclusive end day of the minute before the end; days that stay are not written', () => {
  const r: Rec = { id: 'a', start: '2026-11-16', end: '2026-11-18' };
  const times = eventTimes(sourceOf([], dated, 'Asia/Tokyo'));
  const t = times.read(r)!;
  assert.deepEqual({ start: fmt(t.start), end: fmt(t.end), allDay: t.allDay }, { start: '2026-11-16 00:00', end: '2026-11-19 00:00', allDay: true });
  assert.deepEqual(times.write(r, { start: (t.start + 2 * DAY) as WallTime, end: (t.end + 2 * DAY) as WallTime }, writer()), { id: 'a', start: '2026-11-18', end: '2026-11-20' });
  assert.deepEqual(times.write(r, { end: (t.end + DAY) as WallTime }, writer()), { ...r, end: '2026-11-19' });
  assert.equal(times.write(r, { start: (t.start + 3 * HOUR) as WallTime, end: (t.end - HOUR) as WallTime }, writer()), r, 'same days: the same record');
  const exclusive = eventTimes(sourceOf([], { ...dated, endInclusive: false }, 'Asia/Tokyo'));
  assert.equal(fmt(exclusive.read(r)!.end), '2026-11-18 00:00', 'endInclusive false: the end day is the day after');
  assert.deepEqual(exclusive.write(r, { end: at('2026-11-20') }, writer()), { ...r, end: '2026-11-20' });
});

test('a new record without times takes them in each field kind: date-only fields write the days, timed fields write date-times', () => {
  const w = writer();
  const day = { start: at('2026-11-04'), end: at('2026-11-06') };
  assert.deepEqual(eventTimes(sourceOf([], dated, 'Pacific/Kiritimati')).write({ id: 'n' }, day, w), { id: 'n', start: '2026-11-04', end: '2026-11-05' });
  const slot = { start: at('2026-03-07 09:00'), end: at('2026-03-07 10:15') };
  assert.deepEqual(eventTimes(sourceOf([], timed, 'America/New_York')).write({ id: 'n' }, slot, w), { id: 'n', start: '2026-03-07T09:00:00-05:00', end: '2026-03-07T10:15:00-05:00' });
  assert.deepEqual(w.calls, [], 'no time reaches the writer');
});

test('an end kept as the start plus a length stays where it was given when the start is written first', () => {
  interface Block {
    readonly id: string;
    readonly start: string;
    readonly minutes: number;
  }
  const start = keyField<Block>('start', isoLocalDateTime);
  const from = (r: Block) => start.read(r, 'UTC')!.wall;
  const end: TimeField<Block> = {
    read: (r) => ({ wall: (from(r) + r.minutes * 60_000) as WallTime, dateOnly: false }),
    write: (r, v) => ({ ...r, minutes: (v!.wall - from(r)) / 60_000 }),
  };
  const block: Block = { id: 'b', start: '2026-11-10T12:00', minutes: 90 };
  const times = eventTimes<Block>({ records: createStore<Block>({ getId: (r) => r.id, records: [block] }), fields: { start, end }, zone: 'UTC' });
  const w = { newId: () => 'n', write: (r: Block) => r };
  assert.deepEqual(times.write(block, { start: at('2026-11-10 13:00'), end: at('2026-11-10 13:30') }, w), { ...block, start: '2026-11-10T13:00', minutes: 30 }, 'a start edge resize keeps the end');
  assert.deepEqual(times.write(block, { start: at('2026-11-10 13:00'), end: at('2026-11-10 14:30') }, w), { ...block, start: '2026-11-10T13:00' }, 'a move keeps the length as it was written');
});

test('function fields keep writing every time through the writer', () => {
  interface Plain {
    readonly id: string;
    readonly start: WallTime;
    readonly end: WallTime;
  }
  const calls: EventWrite[] = [];
  const times = eventTimes<Plain>({ records: createStore<Plain>({ getId: (r) => r.id, records: [] }), fields: { start: (r) => r.start, end: (r) => r.end } });
  const r: Plain = { id: 'a', start: at('2026-03-02 09:00'), end: at('2026-03-02 10:00') };
  times.write(r, { start: r.start, end: r.end }, { newId: () => 'x', write: (x, f) => (calls.push(f), x) });
  assert.deepEqual(calls, [{ start: r.start, end: r.end }]);
});

test('a series with an offset start expands in the wall clock of the display zone', () => {
  const recs: Rec[] = [{ id: 's', start: '2026-03-06T14:00:00Z', end: '2026-03-06T15:00:00Z', rrule: 'FREQ=DAILY;COUNT=4' }];
  const starts = (zone: string) => all(sourceOf(recs, timed, zone)).map((o) => fmt(o.start));
  assert.deepEqual(starts('America/New_York'), ['2026-03-06 09:00', '2026-03-07 09:00', '2026-03-08 09:00', '2026-03-09 09:00'], 'the wall time holds across the DST start');
  assert.deepEqual(starts('Asia/Seoul'), ['2026-03-06 23:00', '2026-03-07 23:00', '2026-03-08 23:00', '2026-03-09 23:00']);
});

test('recurring edits write times through the fields: "this" adds an exception, "all" moves the series start', () => {
  const series: Rec = { id: 's', start: '2026-03-02T09:00:00+09:00', end: '2026-03-02T10:00:00+09:00', rrule: 'FREQ=DAILY;COUNT=3' };
  const src = sourceOf([series], timed, 'Asia/Seoul');
  const w = writer();
  const second = all(src)[1]!;
  const later = (r: Rec): Rec => eventTimes(src).write(r, { start: (second.start + HOUR) as WallTime, end: (second.end + HOUR) as WallTime }, w);
  const ops = editOccurrence(src, w, second, 'this', later);
  assert.ok(Array.isArray(ops));
  assert.deepEqual(ops, [{ op: 'add', record: { id: 'n0', start: '2026-03-03T10:00:00+09:00', end: '2026-03-03T11:00:00+09:00', rid: { series: 's', start: wall('2026-03-03 09:00') } } }]);
  const moved = editOccurrence(src, w, second, 'all', later);
  assert.ok(Array.isArray(moved));
  assert.deepEqual(moved.at(-1), { op: 'update', id: 's', record: { ...series, start: '2026-03-02T10:00:00+09:00', end: '2026-03-02T11:00:00+09:00' } });
  for (const c of w.calls) assert.ok(!('start' in c) && !('end' in c), `writer got ${JSON.stringify(c)}`);
});
