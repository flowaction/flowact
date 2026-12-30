import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';
import type { EventFields, EventWriter } from '@flowact/scheduler';
import { isoDate, isoLocalDateTime, keyField, type TimeField } from '@flowact/time';
import { shownRange, writtenRange } from '../src/editor.ts';
import { eventTimes } from '../src/times.ts';

interface Rec {
  readonly id: string;
  readonly start: string;
  readonly end: string;
}

const writer: EventWriter<Rec> = { newId: () => 'n', write: (r) => r };
const day = (iso: string) => ({ wall: Date.parse(`${iso}T00:00Z`) as WallTime, dateOnly: true });

/** The record after the editor shows `record`'s range and its end is entered as `last`, the inclusive last day. */
function edited(fields: EventFields<Rec>, record: Rec, last: string): { shown: string; saved: Rec } {
  const source = { records: createStore<Rec>({ getId: (r) => r.id, records: [record] }), fields, zone: 'Asia/Tokyo' };
  const times = eventTimes(source);
  const t = times.read(record)!;
  const was = shownRange(fields, record, { id: record.id, ...t }, 'Asia/Tokyo');
  const shown = new Date(was.end!.wall).toISOString().slice(0, 10);
  return { shown, saved: times.write(record, writtenRange({ start: was.start, end: day(last) }, was), writer) };
}

const dates = { start: keyField<Rec>('start', isoDate), end: keyField<Rec>('end', isoDate) };
const trip: Rec = { id: 'trip', start: '2026-11-16', end: '2026-11-20' };

test('a date-only end shows and saves as the inclusive last day', () => {
  assert.deepEqual(edited(dates, trip, '2026-11-22'), { shown: '2026-11-20', saved: { ...trip, end: '2026-11-22' } });
});

test('with endInclusive false the end shows as the last day, the day before the field, and saves as the day after it', () => {
  const r = { ...trip, end: '2026-11-21' };
  assert.deepEqual(edited({ ...dates, endInclusive: false }, r, '2026-11-22'), { shown: '2026-11-20', saved: { ...r, end: '2026-11-23' } });
});

test('a range entered as shown writes nothing', () => {
  const r = { ...trip, end: '2026-11-21' };
  const fields = { ...dates, endInclusive: false };
  const t = eventTimes({ records: createStore<Rec>({ getId: (x) => x.id, records: [r] }), fields, zone: 'UTC' }).read(r)!;
  const was = shownRange(fields, r, { id: r.id, ...t }, 'UTC');
  assert.deepEqual(writtenRange({ ...was }, was), {});
});

test('a start keyed over an end kept as the start plus a length saves the end as shown', () => {
  interface Block {
    readonly id: string;
    readonly start: string;
    readonly minutes: number;
  }
  const start = keyField<Block>('start', isoLocalDateTime);
  const at = (r: Block) => start.read(r, 'UTC')!.wall;
  const end: TimeField<Block> = {
    read: (r) => ({ wall: (at(r) + r.minutes * 60_000) as WallTime, dateOnly: false }),
    write: (r, v) => ({ ...r, minutes: (v!.wall - at(r)) / 60_000 }),
  };
  const fields = { start, end };
  const block: Block = { id: 'b', start: '2026-11-10T12:00', minutes: 90 };
  const times = eventTimes({ records: createStore<Block>({ getId: (r) => r.id, records: [block] }), fields, zone: 'UTC' });
  const was = shownRange(fields, block, { id: 'b', ...times.read(block)! }, 'UTC');
  const moved = { start: { wall: (was.start!.wall + 3_600_000) as WallTime, dateOnly: false }, end: was.end };
  assert.deepEqual(times.write(block, writtenRange(moved, was), { newId: () => 'n', write: (r) => r }), { ...block, start: '2026-11-10T13:00', minutes: 30 });
});
