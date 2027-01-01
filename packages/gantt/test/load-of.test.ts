import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asMinute, WorkCalendar, type Assignment } from '@flowact/scheduling';
import { fillLoad, loadOf, loadRows } from '../src/load.ts';
import { taskReader, type TaskSpan } from '../src/tasks.ts';

test('a load cell names the tasks that book its period, each once and none that only reach past it', () => {
  const day = [[480, 960]] as const;
  const calendar = new WorkCalendar({ week: Array.from({ length: 7 }, () => day) });
  const at = (d: number, h: number) => asMinute((d * 24 + h) * 60);
  const tasks = new Map<string, { start: number; end: number; who: Assignment[] }>([
    ['a', { start: at(0, 8), end: at(1, 16), who: [{ resource: 'kim' }, { resource: 'kim', units: 0.5 }] }],
    ['b', { start: at(1, 8), end: at(2, 16), who: [{ resource: 'kim', units: 0.5 }] }],
    // Reaches into the day, but works none of it: its first day is the next.
    ['c', { start: at(1, 20), end: at(2, 16), who: [{ resource: 'kim' }] }],
    ['d', { start: at(1, 8), end: at(1, 16), who: [{ resource: 'lee' }] }],
  ]);
  const source = { ids: () => [...tasks.keys()], get: (id: unknown) => tasks.get(String(id)) };
  const reader = taskReader<{ start: number; end: number; who: Assignment[] }>({ start: 'start', end: 'end', assignments: 'who' } as never, calendar, undefined, 'UTC');
  const rows = loadRows({ records: { ids: () => ['kim', 'lee'], get: String } }, calendar, undefined);
  fillLoad(rows, source as never, reader, new Map([...tasks].map(([id, t]) => [id, { kind: 'task', start: t.start, end: t.end } as TaskSpan])));
  const second = { start: at(1, 0), end: at(2, 0) };
  assert.deepEqual(loadOf(rows[0]!, second), { resource: 'kim', ...second, load: 960, available: 480, over: true, ids: ['a', 'b'] });
  assert.deepEqual(loadOf(rows[1]!, second).ids, ['d']);
  assert.deepEqual(loadOf(rows[1]!, { start: at(5, 0), end: at(6, 0) }), { resource: 'lee', start: at(5, 0), end: at(6, 0), load: 0, available: 480, over: false, ids: [] });
});
