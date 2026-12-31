import { createStore } from 'flowact/data';
import type { ColumnDef } from 'flowact/grid';
import { autoSchedule, minuteFromCivil, WorkCalendar } from 'flowact/scheduling';
import { isoDate, keyField } from 'flowact/time';

/** One record of your app. The views read it through `fields` and `columns`, so any shape works. */
export interface Task {
  readonly id: string;
  readonly name: string;
  readonly team: string;
  readonly start: string;
  readonly end: string;
  readonly progress: number;
  readonly after?: readonly { readonly source: string; readonly type: 'FS' }[];
}

/** The one place the records are in. Load them from your server here. */
export const store = createStore<Task>({
  getId: (task) => task.id,
  records: [
    { id: 'survey', name: 'Site survey', team: 'Design', start: '2027-01-11', end: '2027-01-14', progress: 1 },
    { id: 'drawings', name: 'Drawings', team: 'Design', start: '2027-01-15', end: '2027-01-22', progress: 0.5, after: [{ source: 'survey', type: 'FS' }] },
    { id: 'wiring', name: 'Electrical work', team: 'Build', start: '2027-01-25', end: '2027-02-03', progress: 0, after: [{ source: 'drawings', type: 'FS' }] },
    { id: 'walls', name: 'Walls and floor', team: 'Build', start: '2027-01-25', end: '2027-01-29', progress: 0, after: [{ source: 'drawings', type: 'FS' }] },
    { id: 'handover', name: 'Handover', team: 'Office', start: '2027-02-04', end: '2027-02-05', progress: 0, after: [{ source: 'wiring', type: 'FS' }, { source: 'walls', type: 'FS' }] },
  ],
});

export const fields = {
  name: 'name',
  start: keyField<Task>('start', isoDate),
  end: keyField<Task>('end', isoDate),
  progress: 'progress',
  predecessors: 'after',
} as const;

const day = [[9 * 60, 17 * 60]] as const; // work from 9:00 to 17:00, in minutes
export const calendar = new WorkCalendar({ week: [[], day, day, day, day, day, []] }); // Sunday first

/** Moves the tasks that depend on an edited one, in the same undo step. */
export const scheduler = autoSchedule(store, fields, { calendar, project: { start: minuteFromCivil({ year: 2027, month: 1, day: 11 }) } });

export const TEAMS = ['Design', 'Build', 'Office'];

export const ganttColumns: ColumnDef<Task>[] = [{ id: 'name', header: 'Task', value: (task) => task.name, width: 200 }];

/** A column with `set` can be edited, and so can a `time` column. */
export const gridColumns: ColumnDef<Task>[] = [
  { id: 'name', header: 'Task', value: (task) => task.name, set: (task, name) => ({ ...task, name: String(name ?? '') }), width: 220 },
  { id: 'team', header: 'Team', value: (task) => task.team, set: (task, team) => ({ ...task, team: String(team ?? '') }), type: 'set', options: TEAMS },
  { id: 'start', header: 'Start', time: fields.start },
  { id: 'end', header: 'End', time: fields.end },
  { id: 'progress', header: 'Done', value: (task) => task.progress, format: (done) => `${Math.round(Number(done) * 100)}%`, type: 'number', align: 'end' },
];

/** Adds a task of one day. */
export function addTask(name: string, team: string, date: string): void {
  store.transact((draft) => draft.add({ id: crypto.randomUUID(), name, team, start: date, end: date, progress: 0 }));
}
