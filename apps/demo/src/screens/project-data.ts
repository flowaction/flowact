/** Tasks of the project screen, their schedule, and what the screen shows of them. */
import { createStore, type Id } from '@flowact/data';
import type { GanttFields } from '@flowact/gantt';
import type { ColumnDef } from '@flowact/grid';
import { autoSchedule, minuteFromCivil, WorkCalendar, type DayHours, type Predecessor } from '@flowact/scheduling';

export interface Task {
  readonly id: string;
  readonly name: string;
  readonly kind: 'task' | 'summary' | 'milestone';
  readonly parent?: string;
  readonly start?: number;
  readonly end?: number;
  /** Working minutes. */
  readonly duration?: number;
  readonly progress?: number;
  readonly preds?: readonly Predecessor[];
}

const DAY = 480;
const hours: DayHours = [[480, 720], [780, 1020]];
export const calendar = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []] });
const at = (month: number, day: number, hour: number) => minuteFromCivil({ year: 2027, month, day, hour });
const start = at(1, 11, 8);
const after = (id: string): readonly Predecessor[] => [{ source: id }];

export const store = createStore<Task>({
  getId: (task) => task.id,
  historyLimit: 50,
  records: [
    { id: 'design', name: 'Design', kind: 'summary', start, end: at(1, 20, 17) },
    { id: 'survey', name: 'Site survey', kind: 'task', parent: 'design', start, end: at(1, 13, 17), duration: 3 * DAY, progress: 1 },
    { id: 'plans', name: 'Floor plans', kind: 'task', parent: 'design', start: at(1, 14, 8), end: at(1, 20, 17), duration: 5 * DAY, progress: 0.6, preds: after('survey') },
    { id: 'approved', name: 'Plans approved', kind: 'milestone', parent: 'design', start: at(1, 20, 17), end: at(1, 20, 17), duration: 0, preds: after('plans') },
    { id: 'build', name: 'Build', kind: 'summary', start: at(1, 21, 8), end: at(2, 15, 17) },
    { id: 'ground', name: 'Groundwork', kind: 'task', parent: 'build', start: at(1, 21, 8), end: at(1, 28, 17), duration: 6 * DAY, preds: after('approved') },
    { id: 'frame', name: 'Frame', kind: 'task', parent: 'build', start: at(1, 29, 8), end: at(2, 9, 17), duration: 8 * DAY, preds: after('ground') },
    { id: 'roof', name: 'Roof', kind: 'task', parent: 'build', start: at(2, 10, 8), end: at(2, 15, 17), duration: 4 * DAY, preds: after('frame') },
  ],
});
export const fields: GanttFields<Task> = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'preds', name: 'name', progress: 'progress' };
export const scheduler = autoSchedule(store, fields, { project: { start }, calendar });
export const columns: readonly ColumnDef<Task>[] = [
  { id: 'name', header: 'Task', width: 190, value: (task) => task.name, set: (task, name) => (typeof name === 'string' && name ? { ...task, name } : task) },
  {
    id: 'days',
    header: 'Days',
    width: 90,
    type: 'number',
    value: (task) => (task.kind === 'task' ? (task.duration ?? 0) / DAY : null),
    set: (task, days) => (typeof days === 'number' ? { ...task, duration: Math.round(days * DAY) } : task),
    editable: (task) => task.kind === 'task',
    validate: (days) => (typeof days === 'number' && days > 0 ? null : 'Type how many days it takes'),
  },
];
export const ZOOMS = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];
const all = (): Task[] => [...store.ids()].map((id: Id) => store.get(id) as Task);
const dayText = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** The numbers above the plan: the tasks alone, the last end as text, the share of the work that is done, and the days it takes. */
export function summary() {
  const tasks = all().filter((task) => task.kind === 'task');
  const work = tasks.reduce((sum, task) => sum + (task.duration ?? 0), 0);
  const done = tasks.reduce((sum, task) => sum + (task.duration ?? 0) * (task.progress ?? 0), 0);
  return { tasks, end: dayText.format(Math.max(...all().map((task) => task.end ?? start)) * 60_000), done: Math.round((done / work) * 100), days: work / DAY };
}
/** Adds a task under Build, after `previous` if there is one. The scheduler sets its dates in the same step. */
export const addTask = (name: string, days: number, previous?: string) =>
  store.transact((draft) => draft.add({ id: crypto.randomUUID(), name, kind: 'task', parent: 'build', start, end: start, duration: days * DAY, ...(previous && { preds: after(previous) }) }));
