/**
 * The work plan pages: one store of tasks shown by a Gantt whose task dialog has sections, a Grid of planned hours, and
 * a Scheduler by person. The vanilla and wrapper pages show the same three from this module. `?unit=week` or `month`
 * sets the hour columns, `?rtl` turns the page, `?fixed=units` (or `work`, `duration`) gives every task that value,
 * `?editor=plain` keeps the dialog of `taskEditor`, `?editor=own` leaves sections out and adds one of the page's own,
 * `?mode=dark` applies the dark theme, and `?lang=ko` takes the Korean pack.
 */
import { createStore } from '@flowact/data';
import { assignmentSection, calendarSection, generalSection, linkSection, taskEditor, TaskFieldError, taskSections, workGrid, type GanttFields, type GanttOptions, type TaskSection, type WorkPeriods, type WorkRow } from '@flowact/gantt';
import type { GridOptions } from '@flowact/grid';
import { ko } from '@flowact/locales/ko';
import type { WallTime } from '@flowact/recurrence';
import { autoSchedule, minuteFromCivil, WorkCalendar, type Assignment, type Constraint, type DayHours, type FixedValue, type Minute, type Predecessor, type TaskKind } from '@flowact/scheduling';
import type { SchedulerOptions } from '@flowact/scheduler';
import { applyPreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import type { TimeField } from '@flowact/time';

const params = new URLSearchParams(location.search);
if (params.has('rtl')) document.documentElement.dir = 'rtl';
if (params.get('mode') === 'dark') applyPreset(document.documentElement, PRESETS[0]!, { mode: 'dark' });
const lang = params.get('lang') === 'ko' ? ko : undefined;

export interface Task {
  readonly id: string;
  readonly name: string;
  readonly kind?: TaskKind;
  readonly parent?: string;
  readonly start?: Minute;
  readonly end?: Minute;
  readonly duration?: number;
  readonly progress?: number;
  readonly work?: number;
  readonly fixed?: FixedValue;
  readonly preds?: readonly Predecessor[];
  readonly constraint?: Constraint;
  readonly calendar?: string;
  readonly team?: readonly Assignment[];
  readonly note?: string;
  readonly locked?: boolean;
}
export interface Person {
  readonly id: string;
  readonly name: string;
}

const office: DayHours = [[480, 720], [780, 1020]];
const early: DayHours = [[360, 840]];
const calendar = new WorkCalendar({ week: [[], office, office, office, office, office, []] });
const calendars = new Map([['early', new WorkCalendar({ week: [[], early, early, early, early, early, []] })]]);
const at = (day: number, hour = 8): Minute => minuteFromCivil({ year: 2026, month: 11, day: 2 + day, hour });

const fixed = (params.get('fixed') ?? undefined) as FixedValue | undefined;
const task = (id: string, name: string, day: number, days: number, team: readonly Assignment[], more: Partial<Task> = {}): Task => {
  const work = team.reduce((sum, a) => sum + (a.units ?? 1) * days * 480, 0);
  return { id, name, parent: 'plan', start: at(day), end: calendar.add(at(day), days * 480), duration: days * 480, progress: 0, team, work, ...(fixed && { fixed }), ...more };
};
const records: readonly Task[] = [
  { id: 'plan', name: 'Office move', kind: 'summary', start: at(0), end: at(15, 17) },
  task('draft', 'Draft the floor plan', 0, 3, [{ resource: 'ann' }, { resource: 'bo', units: 0.5 }]),
  task('order', 'Order furniture', 3, 2, [{ resource: 'bo' }], { preds: [{ source: 'draft' }] }),
  task('wire', 'Wire the network', 3, 4, [{ resource: 'cy' }, { resource: 'ann', units: 0.75 }], { preds: [{ source: 'draft' }] }),
  task('permit', 'Get the permit', 9, 1, [{ resource: 'ann' }], { preds: [{ source: 'wire' }], locked: params.has('locked') }),
  task('carry', 'Carry the boxes', 10, 3, [{ resource: 'bo' }, { resource: 'cy' }], { preds: [{ source: 'permit' }, { source: 'order', lag: 480 }] }),
  { id: 'open', name: 'Opening day', kind: 'milestone', parent: 'plan', start: at(15, 8), end: at(15, 8), preds: [{ source: 'carry' }] },
];
const store = createStore<Task>({ getId: (r) => r.id, records });
const people = createStore<Person>({ getId: (r) => r.id, records: [{ id: 'ann', name: 'Ann' }, { id: 'bo', name: 'Bo' }, { id: 'cy', name: 'Cy' }] });
const resources = { records: people, name: (r: Person) => r.name };
const fields: GanttFields<Task> = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'preds', constraint: 'constraint', calendar: 'calendar', name: 'name', progress: 'progress', assignments: 'team', work: 'work', fixed: 'fixed' };
const scheduler = autoSchedule(store, fields, { project: { start: at(0) }, calendar, calendars, resources });
const readOnly = params.has('locked') ? (r: Task) => r.locked === true : false;

/** A section of the page's own: a note, which may not be empty once it has been there. */
const noteSection: TaskSection<Task> = (el, { record }) => {
  const label = document.createElement('label');
  label.className = 'fs-gantt-field';
  const caption = document.createElement('span');
  caption.className = 'fs-label';
  caption.textContent = 'Note';
  const box = document.createElement('div');
  box.className = 'fs-field';
  const note = document.createElement('input');
  note.name = 'note';
  note.value = record.note ?? '';
  box.append(note);
  label.append(caption, box);
  el.append(label);
  return {
    title: 'Note',
    write(r) {
      if (note.value.length > 20) throw new TaskFieldError('Keep the note under 20 letters', note);
      return note.value === (record.note ?? '') ? r : { ...r, note: note.value };
    },
  };
};
const editors = {
  plain: taskEditor<Task>,
  own: taskSections<Task>([noteSection, generalSection]),
  sections: taskSections<Task>([generalSection, assignmentSection, linkSection, calendarSection]),
};

export const gantt = {
  store,
  fields,
  calendar,
  calendars,
  resources,
  scheduler,
  readOnly,
  columns: [{ id: 'name', header: 'Task', value: (r: Task) => r.name, width: 180 }],
  gridWidth: 180,
  editor: editors[(params.get('editor') ?? 'sections') as keyof typeof editors],
  label: 'Plan',
  locale: lang?.locale ?? 'en-US',
  zone: 'UTC',
  today: false,
  ...(lang && { messages: lang.gantt, gridMessages: lang.grid, timeEditorMessages: lang.timeEditor }),
} satisfies GanttOptions<Task, Person>;

const plan = workGrid<Task, Person>({ store, fields, calendar, calendars, resources, scheduler, readOnly, locale: lang?.locale ?? 'en-US', zone: 'UTC', ...(lang && { messages: lang.gantt }) });
export const periods = (unit = (params.get('unit') ?? 'day') as WorkPeriods['unit']): WorkPeriods => ({ unit, from: at(0, 0), to: at(21, 0) });
export const hours = {
  source: plan.source,
  query: plan.query,
  columns: plan.columns(periods()),
  cellSelection: true,
  label: 'Planned hours',
  rowHeight: 32,
  ...(lang && { messages: lang.grid, locale: lang.locale }),
} satisfies GridOptions<WorkRow>;

const wall = (key: 'start' | 'end'): TimeField<Task> => ({
  read: (r) => (r[key] === undefined ? null : { wall: (r[key]! * 60_000) as WallTime, dateOnly: false }),
  write: (r, v) => ({ ...r, [key]: v === null ? undefined : ((v.wall / 60_000) as Minute) }),
});
export const team = {
  store,
  fields: { start: wall('start'), end: wall('end') },
  // Both times are `TimeField`s, which write themselves.
  writer: { write: (r: Task) => r, newId: () => crypto.randomUUID() },
  title: (r: Task) => r.name,
  filter: (r: Task) => r.kind === undefined,
  resources: { ...resources, assignments: 'team' as const },
  view: 'resource-week' as const,
  date: (at(0) * 60_000) as WallTime,
  zone: 'UTC',
  locale: lang?.locale ?? 'en-US',
  calendar,
  label: 'People',
  now: () => (at(0) * 60_000) as WallTime,
  ...(lang && { messages: lang.scheduler }),
} satisfies SchedulerOptions<Task, Person>;

Object.assign(window, { store, schedule: scheduler, plan, periods });
