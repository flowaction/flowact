// The table a server writes for a timeline view: a row per lane with the items of the shown range and their dates.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Id } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';
import { isoDate, keyField } from '@flowact/time';
import { valueLanes } from '@flowact/timeline';
import { timelineViewFirstView, type TimelineViewOptions } from '../src/index.ts';

interface Task {
  readonly id: string;
  readonly name: string;
  readonly who: string | null;
  readonly start?: string;
  readonly end?: string;
}
interface Person {
  readonly id: string;
  readonly role: string;
}
const options: TimelineViewOptions<Task, Person> = {
  store: createStore<Task>({
    getId: (t) => t.id,
    records: [
      { id: '1', name: 'Build', who: 'ann', start: '2026-03-10', end: '2026-03-12' },
      { id: '2', name: 'Plan & draw', who: 'ann', start: '2026-03-02', end: '2026-03-02' },
      { id: '3', name: 'Later', who: 'bob', start: '2026-05-02', end: '2026-05-03' },
      { id: '4', name: 'Some day', who: 'bob' },
    ],
  }),
  fields: { start: keyField('start', isoDate), end: keyField('end', isoDate) },
  title: (t) => t.name,
  lanes: {
    records: createStore<Person>({ getId: (p) => p.id, records: [{ id: 'ann', role: 'Builder' }, { id: 'bob', role: 'Lead' }] }),
    name: (p) => p.id,
    field: valueLanes<Task, Id>({ read: (t) => t.who ?? undefined, write: (t, who) => ({ ...t, who: who as string }) }),
    columns: [{ header: 'Role', text: (p) => p.role }],
  },
  date: Date.UTC(2026, 2, 4) as WallTime,
  locale: 'en-US',
  zone: 'UTC',
};
const rows = (html: string): string[] => [...html.matchAll(/<tr>(.*?)<\/tr>/gs)].map((m) => m[1]!.replace(/<\/t[hd]>/g, '|').replace(/<\/li>/g, ';').replace(/<[^>]*>/g, '').replace(/\u2009/g, ' '));

test('a lane has its name, columns, and the items of the range by start; undated records come last', () => {
  assert.deepEqual(rows(timelineViewFirstView(options)), [
    'Lane|Role|March 2026|',
    'None|||',
    'ann|Builder|Plan &amp; draw\nMar 2, 2026;Build\nMar 10 – 12, 2026;|',
    'bob|Lead||',
    'No dates||Some day;|',
  ]);
});

test('the limit holds for the lanes and for the items of a lane', () => {
  const html = rows(timelineViewFirstView({ ...options, undated: false }, { rows: 2 }));
  assert.equal(html.length, 4);
  assert.equal(html[3], '+1|');
});
