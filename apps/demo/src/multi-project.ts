/**
 * Three projects from two local sources in one store, drawn by Gantt, Scheduler and Grid at once.
 * `alpha` holds P1 and P2, `beta` holds P3, and each connection takes its own records (`ConnectOptions.owns`), so
 * neither load clears the other's and an edit is saved only by the source that holds the record. The Gantt reads
 * `fields.projectKey`, so `critical` and `slack` are per project.
 * Shift moves the first task of P1 and of P3 one day later in one transaction. Refuse makes beta's next save fail,
 * which rolls back its record alone and leaves the user one undo step. `window.saves` lists every save per source.
 */
import { connect, createStore, type Id } from '@flowact/data';
import { createGantt, type GanttFields } from '@flowact/gantt';
import { createGrid, type ColumnDef } from '@flowact/grid';
import { createScheduler, type EventFields } from '@flowact/scheduler';
import { minuteFromCivil, WorkCalendar, type Minute } from '@flowact/scheduling';
import type { WallTime } from '@flowact/recurrence';

type Source = 'alpha' | 'beta';

interface Task {
  readonly id: string;
  /** Which source holds the record. `owns` reads it, so a change of it moves the record between sources. */
  readonly src: Source;
  /** Which project the record belongs to. The Gantt passes it to the engine as `ScheduleTask.projectKey`. */
  readonly project: string;
  readonly name: string;
  readonly kind: 'task' | 'summary';
  readonly parent?: string;
  readonly start: Minute;
  readonly duration: number;
  readonly preds?: readonly { readonly source: string }[];
}

const DAY = 480;
const WEEK = 1440 * 7;
const HOURS = [[480, 720], [780, 1020]] as const;
const calendar = new WorkCalendar({ week: [[], HOURS, HOURS, HOURS, HOURS, HOURS, []] });
/** A Monday. */
const START = minuteFromCivil({ year: 2027, month: 1, day: 4, hour: 8 });
/** The working minute `days` work days after the start of the project, which is where the task before it ended. */
const at = (days: number): Minute => calendar.next(calendar.add(START, days * DAY));

/** A project: a summary, a chain of three tasks, and one short task of its own that the chain does not hold. */
function project(src: Source, key: string, lengths: readonly [number, number, number]): Task[] {
  const base = { src, project: key } as const;
  const out: Task[] = [{ ...base, id: key, name: key, kind: 'summary', start: START, duration: 0 }];
  let offset = 0;
  lengths.forEach((days, i) => {
    out.push({ ...base, id: `${key}t${i + 1}`, name: `${key} step ${i + 1}`, kind: 'task', parent: key, start: at(offset), duration: days * DAY, ...(i > 0 && { preds: [{ source: `${key}t${i}` }] }) });
    offset += days;
  });
  out.push({ ...base, id: `${key}x`, name: `${key} spare`, kind: 'task', parent: key, start: START, duration: DAY });
  return out;
}

const records: Task[] = [...project('alpha', 'P1', [2, 3, 1]), ...project('alpha', 'P2', [1, 2, 1]), ...project('beta', 'P3', [3, 2, 2])];
const getId = (r: Task): Id => r.id;

export const saves: Record<Source, Id[][]> = { alpha: [], beta: [] };
let refuse = false;
const sourceOf = (src: Source) => ({
  load: async () => records.filter((r) => r.src === src),
  save: async (changes: readonly { readonly id: Id; readonly after?: Task }[]) => {
    saves[src].push(changes.map((c) => c.id));
    if (src === 'beta' && refuse) {
      refuse = false;
      throw new Error('beta refuses this save');
    }
    return { records: changes.flatMap((c) => (c.after ? [c.after] : [])) };
  },
});

const store = createStore<Task>({ getId });
const refused: string[] = [];
const alpha = connect(store, sourceOf('alpha'), { getId, owns: (r) => r.src === 'alpha' });
const beta = connect(store, sourceOf('beta'), { getId, owns: (r) => r.src === 'beta', onReject: (error, reverted) => refused.push(`${String(error)}: ${reverted.flatMap((tx) => tx.changes.map((c) => c.id)).join(' ')}`) });
await Promise.all([alpha.ready, beta.ready]);

const fields: GanttFields<Task> = { start: 'start', duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'preds', name: 'name', projectKey: 'project' };
const columns: readonly ColumnDef<Task>[] = [
  { id: 'name', header: 'Task', value: (r) => r.name, width: 160 },
  { id: 'project', header: 'Project', value: (r) => r.project, width: 80 },
  { id: 'src', header: 'Source', value: (r) => r.src, width: 80 },
];

performance.mark('fs:render-start');
const gantt = createGantt(document.getElementById('gantt') as HTMLElement, {
  store,
  fields,
  calendar,
  columns,
  label: 'Tasks of three projects',
  project: { start: START },
  today: false,
  gridWidth: 340,
  critical: true,
  slack: true,
});

const eventFields: EventFields<Task> = { start: (r) => (r.start * 60_000) as WallTime, end: (r) => ((calendar.add(r.start, r.duration) as number) * 60_000) as WallTime };
const scheduler = createScheduler<Task>(document.getElementById('scheduler') as HTMLElement, {
  store,
  fields: eventFields,
  // A drag writes the start back; the length is the duration field, so a new end is work minutes from the new start.
  writer: { write: (r, { start, end }) => (start === undefined ? r : { ...r, start: Math.round(start / 60_000) as Minute, ...(end !== undefined && { duration: Math.max(DAY, calendar.workBetween(Math.round(start / 60_000) as Minute, Math.round(end / 60_000) as Minute)) }) }), newId: () => `n${store.size}` },
  title: (r) => r.name,
  view: 'week',
  date: (START * 60_000) as WallTime,
  now: () => (START * 60_000) as WallTime,
  zone: 'UTC',
  locale: 'en-US',
  label: 'The same tasks as events',
});

const grid = createGrid(document.getElementById('grid') as HTMLElement, { source: store, columns: [...columns, { id: 'start', header: 'Start', value: (r) => new Date(r.start * 60_000).toISOString().slice(0, 10), width: 110, type: 'date' }], label: 'The same tasks as rows' });
void (document.getElementById('grid') as HTMLElement).offsetHeight;
performance.mark('fs:first-render');

/** One edit over both sources: the first task of P1 and of P3, a day later. */
document.getElementById('shift')!.addEventListener('click', () => {
  store.transact((d) => {
    for (const id of ['P1t1', 'P3t1']) d.update(id, (r) => ({ ...r, start: calendar.next((r.start + 1440) as Minute) }));
  });
});
document.getElementById('refuse')!.addEventListener('click', () => {
  refuse = true;
  (document.getElementById('refuse') as HTMLButtonElement).textContent = 'beta will refuse';
});

Object.assign(window, { gantt, scheduler, grid, store, saves, refused, alpha, beta, WEEK });
