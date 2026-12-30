/** One plan of three projects in one store. Every view of this folder reads it, and an edit in one of them is an edit in all. */
import { createStore, type RecordField, type Scalar } from '@flowact/data';
import type { GanttFields } from '@flowact/gantt';
import { assignmentField, autoSchedule } from '@flowact/scheduling';
import { keyField, minutes, type TimeField, type WallTime } from '@flowact/time';
import { calendar, DAY, PROJECTS, START, TASKS, TEAMS, TODAY, type Task as Planned } from '../../../demo/src/showcase-data.ts';

export { calendar, DAY, PROJECTS, START, TEAMS, TODAY };
/** The board keeps the place of a card in `rank`. */
export type Task = Planned & { readonly rank?: string };

export const store = createStore<Task>({ getId: (task) => task.id, records: TASKS });
export const fields: GanttFields<Task> = { name: 'name', kind: 'kind', parent: 'parent', projectKey: 'project', start: 'start', end: 'end', duration: 'duration', progress: 'progress', predecessors: 'preds' };
export const scheduler = autoSchedule(store, fields, { project: { start: START }, calendar });
export const tasks = (): Task[] => store.ids().map((id) => store.get(id)!);

export const wall = (minute: number) => (minute * 60_000) as WallTime;
export const at = (key: 'start' | 'end') => keyField<Task>(key, minutes);
/** The dates of the work itself. A project has the dates of its tasks, so it has none of its own here. */
export const ofTask = (key: 'start' | 'end'): TimeField<Task> => ({ ...at(key), read: (task, zone) => (task.kind === 'summary' ? undefined : at(key).read(task, zone)) });
export const isTask = (task: Task) => task.kind === 'task';
export const daysOf = (task: Task) => (task.duration ?? 0) / DAY;

export const assigned = assignmentField<Task>('team');
export const teamOf = (task: Task) => String(task.team?.[0]?.resource ?? '');
export const teamName = (id: string) => TEAMS.find((team) => team.id === id)?.name ?? 'No team yet';
export const TEAM_FIELD: RecordField<Task, Scalar> = {
  read: teamOf,
  write: ({ team: _old, ...task }, team) => (team ? { ...task, team: [{ resource: String(team) }] } : task),
};
export const projectName = (task: Task) => PROJECTS.find((one) => one.id === task.project)!.name;
export const color = (task: Task) => `var(--fs-chart-${PROJECTS.findIndex((one) => one.id === task.project) + 1})`;

const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const dayText = (minute: number | undefined, format = short) => (minute === undefined ? '' : format.format(minute * 60_000));
