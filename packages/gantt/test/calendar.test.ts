// Which calendar a bar is drawn on: inheritance and the assignments mapping, against autoSchedule.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { asMinute, autoSchedule, WorkCalendar, type Assignment, type ResourceSource } from '@flowact/scheduling';
import { readSpans, taskReader, type GanttFields } from '../src/tasks.ts';

interface T {
  readonly id: string;
  readonly kind?: 'task' | 'summary';
  readonly parent?: string;
  readonly start?: number;
  readonly duration?: number;
  readonly calendar?: string;
  readonly team?: readonly Assignment[];
}

const day = (h0: number, h1: number) => [[h0 * 60, h1 * 60]] as const;
const office = new WorkCalendar({ week: [[], day(9, 17), day(9, 17), day(9, 17), day(9, 17), day(9, 17), []] });
const mornings = new WorkCalendar({ week: [[], day(9, 12), day(9, 12), day(9, 12), day(9, 12), day(9, 12), []] });
const calendars = new Map([['mornings', mornings], ['office', office]]);
const fields: GanttFields<T> = { start: 'start', duration: 'duration', kind: 'kind', parent: 'parent', calendar: 'calendar' };
const MON = asMinute(Date.UTC(2026, 10, 2) / 60_000);
const H = 60;

test('with inheritance a bar is drawn on its nearest ancestor summary calendar, as autoSchedule schedules it', () => {
  const store = createStore<T>({ getId: (r) => r.id });
  const auto = autoSchedule(store, fields, { project: { start: MON }, calendar: office, calendars, inheritCalendar: true, zone: 'UTC' });
  store.transact((d) => {
    d.add({ id: 'top', kind: 'summary', calendar: 'mornings' });
    d.add({ id: 'mid', kind: 'summary', parent: 'top' });
    d.add({ id: 'c', parent: 'mid', start: MON + 9 * H, duration: 6 * H });
    d.add({ id: 'own', parent: 'mid', start: MON + 9 * H, duration: 6 * H, calendar: 'office' });
    d.add({ id: 'root', start: MON + 9 * H, duration: 6 * H });
  });
  const ends = (inherit: boolean) => {
    const reader = taskReader(fields, office, calendars, 'UTC', undefined, inherit ? store.get : undefined);
    const spans = readSpans(store, reader, 'rollup');
    return ['c', 'own', 'root'].map((id) => spans.get(id)!.end);
  };
  const tue12 = MON + 36 * H;
  const mon15 = MON + 15 * H;
  assert.deepEqual(ends(true), [tue12, mon15, mon15], 'c skips mid, which has no calendar of its own, and takes top mornings');
  assert.deepEqual(ends(false), [mon15, mon15, mon15], 'without inheritance c is on the default calendar');
  const reader = taskReader(fields, office, calendars, 'UTC', undefined, store.get);
  for (const id of ['top', 'mid', 'c', 'own', 'root']) assert.equal(reader.calendarOf(store.get(id)!), auto.calendarOf(store.get(id)!), id);
  auto.dispose();
});

test('without an assignments mapping no calendar is resolved: resources are not read and a task calendar key is taken as is', () => {
  let reads = 0;
  const resources: ResourceSource<{ readonly id: string; readonly calendar?: string }> = {
    records: createStore({ getId: (r) => r.id, records: [{ id: 'b', calendar: 'mornings' }] }),
    calendar: (r) => (reads++, r.calendar),
  };
  const reader = taskReader(fields, office, calendars, 'UTC', resources);
  assert.equal(reads, 0, 'no resource calendar is read');
  assert.equal(reader.calendarOf({ id: 'x', team: [{ resource: 'b' }] }), office, 'an unmapped team does not limit');
  assert.equal(reader.calendarKey({ id: 'x', calendar: '\0x' }), '\0x', 'with no merged calendar a U+0000 key is an unknown key, not a RangeError');
});
