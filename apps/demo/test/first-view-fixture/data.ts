// What the four apps of first-view.test.mjs show: the same five views, on the server and in the browser.
import { createStore, type Id } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';
import { minuteFromCivil, WorkCalendar, type DayHours } from '@flowact/scheduling';
import { isoDate, keyField } from '@flowact/time';
import { valueLanes } from '@flowact/timeline';

export interface Task {
  readonly id: string;
  readonly name: string;
  readonly cost: number;
  readonly team: string;
  readonly status: string;
  readonly rank: string;
  readonly start: number;
  readonly end: number;
  readonly from: string;
  readonly to: string;
}
const minute = (day: number) => minuteFromCivil({ year: 2026, month: 3, day, hour: 9 });
export const records: readonly Task[] = Array.from({ length: 80 }, (_, i) => ({
  id: `t${i}`,
  name: i === 1 ? 'Dig <b>"deep"</b> & wide' : `Task ${i}`,
  cost: (i * 37) % 1000,
  team: i % 2 ? 'b' : 'a',
  status: i % 3 ? 'todo' : 'done',
  rank: `a${String(i).padStart(3, '0')}`,
  start: minute((i % 20) + 1),
  end: minute((i % 20) + 2),
  from: `2026-03-${String((i % 20) + 1).padStart(2, '0')}`,
  to: `2026-03-${String((i % 20) + 2).padStart(2, '0')}`,
}));
const store = createStore<Task>({ getId: (t) => t.id, records });
const all: DayHours = [[0, 1440]];
const date = Date.UTC(2026, 2, 4) as WallTime;
const text = { locale: 'en-US', zone: 'UTC' };

export const grid = {
  source: store,
  label: 'Costs',
  columns: [
    { id: 'name', header: 'Name', value: (t: Task) => t.name, width: 260 },
    { id: 'cost', header: 'Cost', type: 'number' as const, value: (t: Task) => t.cost, format: (v: unknown) => `$${v}`, align: 'end' as const, width: 120, aggregate: 'sum' as const },
  ],
  columnState: { columns: [], sort: [{ col: 'cost', dir: 'desc' as const }], filters: {} },
  ...text,
};
export const gantt = {
  store,
  fields: { start: 'start', end: 'end' } as never,
  calendar: new WorkCalendar({ week: Array<DayHours>(7).fill(all) }),
  columns: [{ id: 'name', header: 'Task', value: (t: Task) => t.name }],
  ...text,
};
export const scheduler = {
  store,
  fields: { start: (t: Task) => (t.start * 60_000) as WallTime, end: (t: Task) => (t.end * 60_000) as WallTime, allDay: () => false } as never,
  writer: { newId: () => 'new', write: (t: Task) => t } as never,
  title: (t: Task) => t.name,
  date,
  ...text,
};
export const timeline = {
  store,
  fields: { start: keyField<Task, 'from'>('from', isoDate), end: keyField<Task, 'to'>('to', isoDate) } as never,
  title: (t: Task) => t.name,
  lanes: { records: createStore({ getId: (l: { id: string }) => l.id, records: [{ id: 'a' }, { id: 'b' }] }), name: (l: { id: string }) => `Team ${l.id}`, field: valueLanes<Task, Id>({ read: (t) => t.team, write: (t, team) => ({ ...t, team: team as string }) }) },
  date,
  ...text,
};
export const kanban = {
  store,
  column: 'status' as const,
  columns: [{ id: 'todo', label: 'To do' }, { id: 'done', label: 'Done' }],
  rank: 'rank' as const,
  cardHeight: 60,
};
export const card = (t: Task): string => t.name;
export const boxes = ['grid', 'gantt', 'scheduler', 'timeline', 'kanban'] as const;
