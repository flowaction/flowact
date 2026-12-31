/** The records of the schedule blocks: one plan, five people, and how the views read them. Put your own store in its place. */
import { createStore } from '@flowact/data';
import type { GanttFields } from '@flowact/gantt';
import { assignmentField, autoSchedule, minuteFromCivil, WorkCalendar, type Assignment, type DayHours, type Predecessor } from '@flowact/scheduling';
import { keyField, minutes, type WallTime } from '@flowact/time';
import { assignmentLanes } from '@flowact/timeline';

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
  readonly who?: readonly Assignment[];
  readonly rank?: string;
}
export interface Person { readonly id: string; readonly name: string; readonly role: string }

export const DAY = 480;
const hours: DayHours = [[480, 720], [780, 1020]];
export const calendar = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []] });
export const at = (month: number, day: number, hour: number) => minuteFromCivil({ year: 2027, month, day, hour });
export const START = at(1, 11, 8);
export const wall = (minute: number) => (minute * 60_000) as WallTime;
const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const dayText = (minute?: number) => (minute === undefined ? 'No date' : short.format(minute * 60_000));

export const PEOPLE: readonly Person[] = [
  { id: 'hana', name: 'Hana Seo', role: 'Site lead' }, { id: 'ola', name: 'Ola Berg', role: 'Carpenter' }, { id: 'kenji', name: 'Kenji Arai', role: 'Glazier' }, { id: 'ruth', name: 'Ruth Okafor', role: 'Heating' }, { id: 'ines', name: 'Ines Moreau', role: 'Electrician' },
];
export const nameOf = (id: string) => PEOPLE.find((one) => one.id === id)?.name ?? id;

const task = (id: string, name: string, parent: string, from: number, to: number, days: number, who: string, progress = 0, after?: string): Task => ({
  id, name, kind: 'task', parent, start: from, end: to, duration: days * DAY, progress, who: [{ resource: who }], ...(after && { preds: [{ source: after }] }),
});
const TASKS: readonly Task[] = [
  { id: 'prepare', name: 'Prepare', kind: 'summary', start: START, end: at(1, 20, 17) },
  task('survey', 'Site survey', 'prepare', START, at(1, 13, 17), 3, 'hana', 1),
  task('order', 'Order the glass', 'prepare', at(1, 14, 8), at(1, 15, 17), 2, 'kenji', 1, 'survey'),
  task('frames', 'Remove old frames', 'prepare', at(1, 14, 8), at(1, 20, 17), 5, 'ola', 0.6, 'survey'),
  { id: 'build', name: 'Build', kind: 'summary', start: at(1, 21, 8), end: at(2, 5, 17) },
  task('glass', 'Install the glass', 'build', at(1, 21, 8), at(1, 28, 17), 6, 'kenji', 0, 'frames'),
  task('heating', 'Connect the heating', 'build', at(1, 21, 8), at(1, 26, 17), 4, 'ruth', 0, 'frames'),
  task('lights', 'Hang the lights', 'build', at(1, 29, 8), at(2, 2, 17), 3, 'ines', 0, 'glass'),
  task('check', 'Final check', 'build', at(2, 3, 8), at(2, 5, 17), 3, 'hana', 0, 'lights'),
  { id: 'open', name: 'Hand over', kind: 'milestone', parent: 'build', start: at(2, 5, 17), end: at(2, 5, 17), duration: 0, preds: [{ source: 'check' }] },
];

export const fields: GanttFields<Task> = { name: 'name', kind: 'kind', parent: 'parent', start: 'start', end: 'end', duration: 'duration', progress: 'progress', predecessors: 'preds' };
export const columns = [{ id: 'name', header: 'Task', width: 180, value: (one: Task) => one.name }];
export const times = { start: keyField<Task>('start', minutes), end: keyField<Task>('end', minutes) };
export const assigned = assignmentField<Task>('who');
export const isTask = (one: Task) => one.kind === 'task';
export const titleOf = (one: Task) => one.name;
/** A row for each person. */
export const lanes = { records: { ids: () => PEOPLE.map((one) => one.id), get: (id: string | number) => PEOPLE.find((one) => one.id === id) }, name: (one: Person) => one.name, field: assignmentLanes(assigned), capacity: () => 1 };

/** A plan of its own for each block, which moves the tasks that wait for a task you move. */
export function makePlan(more: readonly Task[] = []) {
  const store = createStore<Task>({ getId: (one) => one.id, historyLimit: 50, records: [...TASKS, ...more] });
  return { store, scheduler: autoSchedule(store, fields, { project: { start: START }, calendar }) };
}
