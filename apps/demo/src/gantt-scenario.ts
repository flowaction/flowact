/**
 * Gantt page data: N tasks (default 10,000) in a tree of depth 3 (projects, phases, leaves in blocks of
 * 1 + 9 x 10), about 1.5 links per task between leaves of the same project, milestones, a staggered SNET
 * constraint on each project's first leaf, baselines on a third of the leaves, deadlines on every seventh leaf
 * (every other one before its end), and a 5x8 calendar with holidays. A record whose `calendar` is `all-day` works
 * around the clock (`calendars`). Dates come from the scheduling engine, so the store starts as `autoSchedule` would keep it.
 * DOM-free, so the browser test imports it as its oracle.
 */
import { epochDayOf, keySegments, minuteFromCivil, schedule, WorkCalendar, type Assignment, type Constraint, type DayHours, type LinkType, type Minute, type Predecessor, type ScheduleResult, type Segment, type TaskDurationUnit, type TaskKind, type WorkSegment } from '@flowact/scheduling';
import type { GanttFields, TaskBaseline } from '@flowact/gantt';
import type { ColumnDef } from '@flowact/grid';
import { isoDateTime, keyField, type WallTime } from '@flowact/time';
import { rng } from './rng.ts';
import { person, phase as phaseName, project as projectName, uniqueTask } from './sample-names.ts';

export interface Task {
  readonly id: string;
  readonly name: string;
  readonly parent?: string;
  readonly kind: TaskKind;
  readonly start?: number;
  readonly end?: number;
  readonly duration?: number;
  readonly progress?: number;
  readonly baseStart?: number;
  readonly baseEnd?: number;
  /** Saved plans beyond the pair, by `?baselines` (`withPlans`). */
  readonly plans?: readonly TaskBaseline[];
  readonly deadline?: number;
  readonly calendar?: string;
  readonly preds?: readonly Predecessor[];
  readonly constraint?: Constraint;
  readonly assigned?: readonly Assignment[];
  readonly segments?: readonly Segment[];
  readonly manual?: boolean;
  readonly active?: boolean;
  /** `?elapsed`: `elapsed` makes `duration` clock minutes, so the task runs through nights and weekends. */
  readonly durationUnit?: TaskDurationUnit;
}

export interface Resource {
  readonly id: string;
  readonly name: string;
}

export const makeResources = (n: number): Resource[] => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, name: person(i) }));

/**
 * `?resources=N`: leaf `t<i>` with `i % 3 === 0` goes to resource `r<(i / 3) % N>`. Resources have no calendar, so
 * dates stay as scheduled; neighbouring projects overlap, so each resource is over-allocated in some cells and not others.
 */
export function assign<T extends Task | IsoTask>(tasks: readonly T[], n: number): T[] {
  return tasks.map((t) => {
    const i = Number(t.id.slice(1));
    return n > 0 && t.id.startsWith('t') && i % 3 === 0 ? { ...t, assigned: [{ resource: `r${(i / 3) % n}` }] } : t;
  });
}

/**
 * `?baselines`: saved plans `1` to `4` on every dated record, summaries, milestones and inactive tasks included, each
 * a day further back than the one before it, so a row can show the baseline pair and four plans. Every fifth record
 * keeps plan `1` alone, so a key the option draws is missing there; every third holds no plan `1`, so the active
 * baseline is missing while the ones under it are drawn; every seventh also holds `backwards`, whose end is before its
 * start, and `half`, which has no end. The Gantt draws neither, and the option lists them only where a test asks for them.
 */
export function withPlans(tasks: readonly Task[]): Task[] {
  return tasks.map((t) => {
    if (t.start === undefined || t.end === undefined) return t;
    const i = Number(t.id.replace(/\D/g, '')) || 0;
    const plans: TaskBaseline[] = [];
    for (let k = i % 3 === 0 ? 2 : 1; k <= (i % 5 === 0 ? 1 : 4); k++) {
      plans.push({ key: String(k), start: (t.start - k * 1440) as Minute, end: (t.end - k * 1440) as Minute });
    }
    if (i % 7 === 0) {
      plans.push({ key: 'backwards', start: t.end as Minute, end: t.start as Minute });
      plans.push({ key: 'half', start: t.start as Minute } as TaskBaseline);
    }
    return plans.length ? { ...t, plans } : t;
  });
}

export const PROJECT_START = minuteFromCivil({ year: 2026, month: 11, day: 2, hour: 8 });
const hours: DayHours = [[480, 720], [780, 1020]];
const HOLIDAYS = [
  [2026, 11, 26],
  [2026, 12, 25],
  [2027, 1, 1],
  [2027, 1, 18],
  [2027, 2, 15],
  [2027, 5, 31],
  [2027, 7, 5],
] as const;
export const calendar = new WorkCalendar({
  week: [[], hours, hours, hours, hours, hours, []],
  exceptions: HOLIDAYS.map(([year, month, day]) => [epochDayOf(minuteFromCivil({ year, month, day })), []] as const),
});
const allDay: DayHours = [[0, 1440]];
export const calendars: ReadonlyMap<string, WorkCalendar> = new Map([['all-day', new WorkCalendar({ week: [allDay, allDay, allDay, allDay, allDay, allDay, allDay] })]]);

/**
 * The lag reading of a page query: `?workDay=<hours>` a work day of that many hours, `?units` the letters W, T, S, M.
 * The Gantt predecessor column and the PERT edge editor take the same values (`?preds` and `?pert` pages).
 */
export function lagOf(params: URLSearchParams): { workDay?: { hoursPerDay: number; daysPerWeek: number }; units?: Readonly<Record<'w' | 'd' | 'h' | 'm', string>> } {
  return { ...(params.has('workDay') && { workDay: { hoursPerDay: Number(params.get('workDay')), daysPerWeek: 5 } }), ...(params.has('units') && { units: { w: 'W', d: 'T', h: 'S', m: 'M' } }) };
}

export const fields: GanttFields<Task> = {
  start: 'start',
  end: 'end',
  duration: 'duration',
  kind: 'kind',
  parent: 'parent',
  predecessors: 'preds',
  constraint: 'constraint',
  calendar: 'calendar',
  name: 'name',
  progress: 'progress',
  baselineStart: 'baseStart',
  baselineEnd: 'baseEnd',
  baselines: 'plans',
  deadline: 'deadline',
  manual: 'manual',
  active: 'active',
};

const TYPES: readonly LinkType[] = ['FS', 'FS', 'FS', 'FS', 'FS', 'FS', 'SS', 'SS', 'FF', 'SF'];
export const DAY = 480;

/** Tasks without dates: the tree, durations, links, constraints. */
function plan(n: number): Task[] {
  const random = rng(42);
  const out: Task[] = [];
  let project = '';
  let phase = '';
  let leavesOfProject: string[] = [];
  for (let i = 0; i < n; i++) {
    const k = i % 100;
    const p = Math.floor(i / 100);
    if (k === 0) {
      project = `p${p}`;
      leavesOfProject = [];
      out.push({ id: project, name: projectName(p), kind: 'summary' });
      continue;
    }
    if ((k - 1) % 11 === 0) {
      phase = `p${p}.${(k - 1) / 11}`;
      out.push({ id: phase, name: phaseName(p * 9 + (k - 1) / 11), kind: 'summary', parent: project });
      continue;
    }
    const id = `t${i}`;
    const milestone = random() < 0.05;
    const preds: Predecessor[] = [];
    // Links stay within one project and reach back a few leaves, so a link spans few rows.
    const count = leavesOfProject.length === 0 ? 0 : random() < 0.75 ? 2 : 1;
    for (let c = 0; c < count; c++) {
      const back = 1 + Math.floor(random() * Math.min(8, leavesOfProject.length));
      const source = leavesOfProject[leavesOfProject.length - back]!;
      if (preds.some((x) => x.source === source)) continue;
      const lag = random() < 0.2 ? DAY * Math.floor(1 + random() * 2) : 0;
      preds.push({ source, type: TYPES[Math.floor(random() * TYPES.length)]!, ...(lag && { lag }) });
    }
    const first = leavesOfProject.length === 0;
    out.push({
      id,
      name: uniqueTask(p * 90 + Math.floor((k - 1) / 11) * 10 + ((k - 1) % 11) - 1),
      parent: phase,
      kind: milestone ? 'milestone' : 'task',
      ...(milestone ? {} : { duration: DAY * (1 + Math.floor(random() * 5)), progress: Math.round(random() * 100) / 100 }),
      ...(preds.length && { preds }),
      ...(first && { constraint: { type: 'SNET', date: (PROJECT_START + p * 2 * 1440) as Minute } }),
    });
    leavesOfProject.push(id);
  }
  return out;
}

/**
 * `?split`: leaf task `t<i>` with `i % 10 === 3` works its duration in two parts a working day apart, a split task.
 * The first part is half the duration rounded up to the hour.
 */
export function partsOf(t: Task): WorkSegment[] | undefined {
  if (t.kind !== 'task' || !t.id.startsWith('t') || Number(t.id.slice(1)) % 10 !== 3) return undefined;
  const d = t.duration ?? 0;
  const half = Math.ceil(d / 120) * 60;
  return [{ offset: 0, duration: half }, { offset: half + DAY, duration: d - half }];
}

/**
 * `?elapsed`: leaf task `t<i>` with `i % 10 === 7` keeps its length in clock minutes, 24 hours of it, as a concrete
 * cure does. It schedules around the clock, so it runs through nights, weekends and holidays.
 */
export function withElapsed(tasks: readonly Task[]): Task[] {
  return tasks.map((t) => (t.kind === 'task' && t.id.startsWith('t') && Number(t.id.slice(1)) % 10 === 7 ? { ...t, duration: 1440, durationUnit: 'elapsed' as const } : t));
}

/** The engine's schedule of `tasks`, as the oracle for bar and link positions. With `split`, tasks `partsOf` picks are split. */
export function scheduleOf(tasks: readonly Task[], split = false): ScheduleResult<string, string> {
  return schedule({
    tasks: tasks.map((t) => {
      const parts = split ? partsOf(t) : undefined;
      const unit = t.durationUnit === undefined ? {} : { durationUnit: t.durationUnit };
      return {
        id: t.id,
        ...(t.parent !== undefined && { parent: t.parent }),
        ...(t.constraint && { constraint: t.constraint }),
        ...(t.start !== undefined && { start: t.start as Minute }),
        ...(t.kind !== 'task' ? { kind: t.kind } : parts ? { kind: 'task' as const, segments: parts, ...unit } : { kind: 'task' as const, duration: t.duration ?? 0, ...unit }),
      };
    }),
    links: tasks.flatMap((t) => (t.preds ?? []).map((p, i) => ({ id: `${t.id}:${i}`, source: String(p.source), target: t.id, type: p.type ?? 'FS', ...(p.lag !== undefined && { lag: p.lag, ...(p.lagUnit !== undefined && { lagUnit: p.lagUnit }) }) }))),
    project: { start: PROJECT_START },
    calendar,
  });
}

/** With `split`, the tasks `partsOf` picks hold their scheduled parts in `segments`; with `elapsed`, the ones `withElapsed` picks run on the clock. */
export function makeTasks(n: number, split = false, elapsed = false): Task[] {
  const tasks = elapsed ? withElapsed(plan(n)) : plan(n);
  const result = scheduleOf(tasks, split);
  if (!result.ok) throw new Error('scenario has a cycle');
  const random = rng(7);
  return tasks.map((t) => {
    const s = result.tasks.get(t.id)!;
    const baseline = t.kind === 'task' && random() < 0.33;
    const shift = Math.floor(random() * 5 - 1) * 1440;
    const i = Number(t.id.slice(1));
    const deadline = t.id.startsWith('t') && i % 7 === 3 ? s.end + (Math.floor(i / 7) % 2 ? 1440 : -1440) : undefined;
    return { ...t, start: s.start, end: s.end, ...(s.segments && { segments: s.segments }), ...(baseline && { baseStart: s.start - shift, baseEnd: s.end - shift }), ...(deadline !== undefined && { deadline }) };
  });
}

export const date = (t: number | undefined): string | null => {
  if (t === undefined) return null;
  const d = new Date(t * 60_000);
  return d.toISOString().slice(0, 10);
};

export const columns: readonly ColumnDef<Task>[] = [
  { id: 'name', header: 'Task', value: (r) => r.name, width: 170 },
  { id: 'start', header: 'Start', value: (r) => date(r.start), width: 102, type: 'date' },
  { id: 'end', header: 'End', value: (r) => date(r.end), width: 102, type: 'date' },
  { id: 'duration', header: 'Days', value: (r) => (r.duration === undefined ? null : r.duration / DAY), width: 84, align: 'end', type: 'number' },
];

/** `?format=iso`: the same tasks with dates as offset ISO strings in `ISO_ZONE`, read and written through time fields. */
export type IsoTask = Omit<Task, 'start' | 'end' | 'baseStart' | 'baseEnd' | 'deadline' | 'segments'> & {
  readonly start?: string;
  readonly end?: string;
  readonly baseStart?: string;
  readonly baseEnd?: string;
  readonly deadline?: string;
  readonly segments?: readonly { readonly start: string; readonly end: string }[];
};

export const ISO_ZONE = 'Asia/Seoul';

export const isoFields: GanttFields<IsoTask> = {
  ...fields,
  start: keyField('start', isoDateTime),
  end: keyField('end', isoDateTime),
  baselineStart: keyField('baseStart', isoDateTime),
  baselineEnd: keyField('baseEnd', isoDateTime),
  deadline: keyField('deadline', isoDateTime),
} as unknown as GanttFields<IsoTask>;

/** A `Minute` as an offset ISO string in `ISO_ZONE`. */
export const isoOf = (t: number): string => isoDateTime.format({ wall: (t * 60_000) as WallTime, dateOnly: false }, ISO_ZONE, undefined);

export function toIso(t: Task): IsoTask {
  const { start, end, baseStart, baseEnd, deadline, segments, ...rest } = t;
  return {
    ...rest,
    ...(start !== undefined && { start: isoOf(start) }),
    ...(end !== undefined && { end: isoOf(end) }),
    ...(baseStart !== undefined && { baseStart: isoOf(baseStart) }),
    ...(baseEnd !== undefined && { baseEnd: isoOf(baseEnd) }),
    ...(deadline !== undefined && { deadline: isoOf(deadline) }),
    ...(segments && { segments: segments.map((s) => ({ start: isoOf(s.start), end: isoOf(s.end) })) }),
  };
}

export const isoColumns: readonly ColumnDef<IsoTask>[] = [
  columns[0] as unknown as ColumnDef<IsoTask>,
  { id: 'start', header: 'Start', value: (r) => r.start?.slice(0, 10) ?? null, width: 102, type: 'date' },
  { id: 'end', header: 'End', value: (r) => r.end?.slice(0, 10) ?? null, width: 102, type: 'date' },
  columns[3] as unknown as ColumnDef<IsoTask>,
];

/**
 * The page's records, fields, columns and zone for a `format` query value, typed loosely so one page runs both. With
 * `resources`, leaves are assigned (`assign`) and the fields map `assignments`; with `split`, the fields map `segments`, read as ISO strings with `format` `iso`.
 */
export function setupOf(format: string | null, n: number, resources = 0, split = false, plans = false, elapsed: 'unit' | 'noUnit' | false = false) {
  type Row = Task | IsoTask;
  const made = assign(makeTasks(n, split, elapsed !== false), resources);
  const tasks = plans ? withPlans(made) : made;
  const base = format === 'iso'
    ? { records: tasks.map(toIso) as Row[], fields: isoFields as GanttFields<Row>, columns: isoColumns as readonly ColumnDef<Row>[], zone: ISO_ZONE }
    : { records: tasks as Row[], fields: fields as GanttFields<Row>, columns: columns as readonly ColumnDef<Row>[], zone: undefined };
  // `noUnit` keeps the elapsed records but maps no unit field, so the Gantt reads their lengths as working minutes.
  return {
    ...base,
    fields: {
      ...base.fields,
      ...(resources > 0 && { assignments: 'assigned' }),
      ...(elapsed === 'unit' && { durationUnit: 'durationUnit' }),
      ...(split && { segments: format === 'iso' ? keySegments<IsoTask>('segments', isoDateTime) : 'segments' }),
    } as GanttFields<Row>,
  };
}
