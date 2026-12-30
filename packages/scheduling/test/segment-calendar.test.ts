import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { autoSchedule, keySegments, minuteFromCivil, WorkCalendar } from '@flowact/scheduling';
import { isoDateTime, keyField } from '@flowact/time';
import { office } from './projects.ts';

// 2026-11-02 is a Monday. The office calendar works Mon-Fri 8:00-12:00, 13:00-17:00.
const at = (day: number, hour = 0) => minuteFromCivil({ year: 2026, month: 11, day, hour, minute: 0 });
const hours = [[480, 720], [780, 1020]] as const;
const noThursday = new WorkCalendar({ week: [[], hours, hours, hours, [], hours, []] });

interface Sp {
  readonly id: string;
  readonly s?: string | null;
  readonly d?: number;
  readonly segs?: readonly unknown[];
  readonly cal?: string;
}
const fields = { start: keyField<Sp>('s', isoDateTime), duration: 'd', calendar: 'cal', segments: keySegments<Sp>('segs', isoDateTime) } as const;
// Wednesday and Friday, with Thursday between them.
const P: Sp = { id: 'P', s: '2026-11-04T08:00Z', d: 960, segs: [{ start: '2026-11-04T08:00Z', end: '2026-11-04T17:00Z' }, { start: '2026-11-06T08:00Z', end: '2026-11-06T17:00Z' }] };
const storeOf = () => {
  const store = createStore<Sp>({ getId: (r) => r.id, records: [P] });
  autoSchedule(store, fields, { project: { start: at(2, 8) }, calendar: office, calendars: new Map([['no thursday', noThursday]]), zone: 'UTC' });
  return store;
};

test('a start cell edit whose calendar change merges the segments moves the merged list to the new start', () => {
  const store = storeOf();
  store.transact((d) => d.update('P', { s: '2026-11-09T08:00Z', cal: 'no thursday' }));
  // Without Thursday work the gap holds no work, so the two segments read as one: Wednesday and Friday, moved to Monday.
  assert.deepEqual(store.get('P'), { ...P, s: '2026-11-09T08:00Z', cal: 'no thursday', segs: [{ start: '2026-11-09T08:00Z', end: '2026-11-10T17:00Z' }] });
  store.undo();
  assert.equal(store.get('P'), P, 'one undo restores the record');
});

test('a segment edit with a start and a merging calendar in one transaction is not translated: the segments win', () => {
  const store = storeOf();
  const segs = [{ start: '2026-11-16T08:00Z', end: '2026-11-16T17:00Z' }, { start: '2026-11-18T08:00Z', end: '2026-11-18T17:00Z' }];
  store.transact((d) => d.update('P', { s: '2026-11-20T08:00Z', cal: 'no thursday', segs }));
  assert.deepEqual(store.get('P'), { ...P, s: '2026-11-16T08:00Z', cal: 'no thursday', segs }, 'the start field takes the first segment start');
});
