import assert from 'node:assert/strict';
import test from 'node:test';
import { createStore, type Id } from '@flowact/data';
import type { Minute } from '@flowact/scheduling';
import { periodRecords } from '../src/periods.ts';
import type { TaskSpan } from '../src/tasks.ts';

const m = (n: number): Minute => n as Minute;
const range = (a: number, b: number) => ({ start: m(a), end: m(b) });
const span = (kind: TaskSpan['kind'], start: number, end: number, segments?: readonly (readonly [number, number])[]): TaskSpan =>
  ({ kind, start: m(start), end: m(end), ...(segments && { segments: segments.map(([a, b]) => range(a, b)) }) }) as TaskSpan;

test('periodRecords: the tasks with a bar in the period, by the filter of the table and the edits since', () => {
  const store = createStore<{ id: string }>({ getId: (r) => r.id, records: ['sum', 'late', 'split', 'stone', 'off'].map((id) => ({ id })) });
  let spans = new Map<Id, TaskSpan>([
    ['sum', span('summary', 0, 100)],
    ['late', span('task', 50, 60)],
    ['split', span('task', 0, 90, [[0, 10], [80, 90]])],
    ['stone', span('milestone', 50, 50)],
    ['off', span('task', 50, 60)],
  ]);
  let filter: ((r: { id: string }) => boolean) | undefined;
  const source = { store, spans: () => spans, inactive: () => new Set<Id>(['off']), filter: () => filter };
  const [shown, all] = [periodRecords(source, false), periodRecords(source, true)];
  const ids = (p: typeof shown, a: number, b: number) => p.in(range(a, b)).map((r) => r.id);

  assert.deepEqual(ids(shown, 40, 70), ['late', 'stone'], 'no summary, no inactive task, not the gap of a split one');
  assert.deepEqual(ids(shown, 0, 100), ['late', 'split', 'stone'], 'each once, in store order');
  assert.deepEqual([ids(shown, 40, 50), ids(shown, 60, 70)], [[], []], 'an end is outside, and a moment is in the period it starts');
  filter = (r) => r.id === 'stone';
  assert.deepEqual([ids(shown, 40, 70), ids(all, 40, 70)], [['stone'], ['late', 'stone']]);
  spans = new Map(spans).set('stone', span('milestone', 75, 75));
  assert.deepEqual([ids(shown, 40, 70), ids(shown, 70, 80)], [[], ['stone']]);
  store.transact((d) => d.remove('late'));
  assert.deepEqual(ids(all, 40, 70), []);
});
