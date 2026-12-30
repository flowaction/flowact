import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WallTime } from '@flowact/recurrence';
import { DEFAULT_MESSAGES, type EventFields, type EventWriter } from '@flowact/scheduler';
import { isoDate, isoDateTime, keyField, type TimeField } from '@flowact/time';
import { gridViewColumns } from '../src/grid-view.ts';
import { gridViewOrder } from '../src/layout.ts';

interface Rec {
  readonly id: string;
  readonly title: string;
  readonly start: string;
  readonly end: string;
}

const writer: EventWriter<Rec> = { newId: () => 'n', write: (r, f) => ({ ...r, ...(f.title !== undefined && { title: f.title }) }) };
const day = (iso: string) => ({ wall: Date.parse(`${iso}T00:00Z`) as WallTime, dateOnly: true });
const timeOf = (fields: EventFields<Rec>, id: 'start' | 'end') => gridViewColumns(fields, (r) => r.title, writer, DEFAULT_MESSAGES).find((c) => c.id === id)!.time!;
const trip: Rec = { id: 'trip', title: 'Trip', start: '2026-11-16', end: '2026-11-21' };

test('time cells read and write the fields themselves, so an edit keeps the notation', () => {
  const fields = { start: keyField<Rec>('start', isoDateTime), end: keyField<Rec>('end', isoDateTime) };
  const r: Rec = { id: 'a', title: 'A', start: '2026-11-16T09:00:00+09:00', end: '2026-11-16T10:00:00+09:00' };
  assert.equal(timeOf(fields, 'start'), fields.start);
  assert.equal(timeOf(fields, 'end'), fields.end);
  const moved = timeOf(fields, 'start').write(r, { wall: Date.parse('2026-11-17T09:30Z') as WallTime, dateOnly: false }, 'Asia/Seoul');
  assert.equal(moved.start, '2026-11-17T09:30:00+09:00');
});

test('an endInclusive false date-only end shows its last day and writes the day after', () => {
  const end = timeOf({ start: keyField<Rec>('start', isoDate), end: keyField<Rec>('end', isoDate), endInclusive: false }, 'end');
  assert.deepEqual(end.read(trip, 'UTC'), day('2026-11-20'));
  assert.equal(end.write(trip, day('2026-11-22'), 'UTC').end, '2026-11-23');
  assert.equal(end.write(trip, null, 'UTC').end, null, 'emptied');
});

test('function times read as wall times, an all-day end as its last day, and write through the writer', () => {
  const at = (iso: string) => Date.parse(`${iso}Z`) as WallTime;
  const seen: unknown[] = [];
  const fnWriter: EventWriter<Rec> = { newId: () => 'n', write: (r, f) => (seen.push(f), r) };
  const fields: EventFields<Rec> = { start: (r) => at(r.start), end: (r) => at(r.end), allDay: (r) => r.id === 'trip' };
  const cols = gridViewColumns(fields, (r) => r.title, fnWriter, DEFAULT_MESSAGES);
  const [start, end] = [cols[1]!.time!, cols[2]!.time!] as TimeField<Rec>[];
  const tripAt: Rec = { ...trip, start: '2026-11-16T00:00', end: '2026-11-21T00:00' };
  assert.deepEqual(end!.read(tripAt, 'UTC'), day('2026-11-20'));
  assert.equal(end!.floating?.(tripAt), true);
  end!.write(tripAt, day('2026-11-22'), 'UTC');
  start!.write({ ...tripAt, id: 'b' }, { wall: at('2026-11-16T09:15'), dateOnly: false }, 'UTC');
  assert.deepEqual(seen, [{ end: at('2026-11-23T00:00') }, { start: at('2026-11-16T09:15') }]);
  assert.throws(() => start!.write(tripAt, null, 'UTC'), RangeError);
});

test('title, start and end come before the app columns; the title writes through the writer', () => {
  const extra = [{ id: 'place', header: 'Place', value: () => 'here' }];
  const cols = gridViewColumns({ start: keyField<Rec>('start', isoDate), end: keyField<Rec>('end', isoDate) }, (r) => r.title, writer, DEFAULT_MESSAGES, extra);
  assert.deepEqual(cols.map((c) => `${c.id}:${c.header}`), ['title:Title', 'start:Start', 'end:End', 'place:Place']);
  assert.equal(cols[0]!.set!(trip, 'Retreat').title, 'Retreat');
});

test('unsorted rows go by start, then end, then id', () => {
  const t = (start: number, end: number) => ({ start: start as WallTime, end: end as WallTime, allDay: false });
  const times = new Map([['b', t(1, 3)], ['a', t(1, 3)], ['c', t(1, 2)], ['d', t(0, 9)], ['10', t(5, 6)], ['9', t(5, 6)]]);
  assert.deepEqual(gridViewOrder(times.keys(), (id) => times.get(String(id))), ['d', 'c', 'a', 'b', '9', '10']);
});
