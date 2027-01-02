import type { FieldOf, GroupLevel, Id, RecordField, RowSource } from '@flowact/data';
import {
  assignmentField,
  civilFromMinute,
  elapsedCalendar,
  isUnscheduled,
  MINUTES_PER_DAY,
  schedule,
  shiftSegments,
  taskCalendars,
  type Assignment,
  taskTimes,
  type Constraint,
  type CriticalMeasure,
  type DateField,
  type LinkType,
  type Minute,
  type Predecessor,
  type ProjectAnchor,
  readField,
  type ResourceSource,
  type ScheduleCalendars,
  type ScheduleLink,
  type TaskDurationUnit,
  type ScheduleResult,
  type ScheduleTask,
  type Segment,
  type TaskFieldMap,
  type TaskDates,
  type TaskKind,
  type TaskTimes,
  type Actual,
  type WorkCalendar,
} from '@flowact/scheduling';
import type { TaskBaseline } from './baseline.ts';
import { dateText, type DateFields, type DateTextOptions, type TimeField } from '@flowact/time';
import { DEFAULT_MESSAGES as TIME_MESSAGES, formatSignedDuration, type DurationUnits } from '@flowact/time-editor';
import { addUnits, scaleWidth, spanX, timeScale, unitStart, xOf, ZOOM_LEVELS, type ScaleOptions, type TimeScale, type TimeUnit, type UnitStep, type ZoomLevel } from '@flowact/timeline';
import { shiftWork } from './edit.ts';

/**
 * The scheduling field map plus what only the view reads. Baseline and deadline dates are dates like `start`; a
 * date-only deadline is the end of that day. Progress is 0 to 1.
 * Name and progress, like kind, parent, constraint and calendar, are a key or a `RecordField`.
 */
export type GanttFields<R> = TaskFieldMap<R> & {
  readonly name?: FieldOf<R, string | undefined> | RecordField<R, string>;
  readonly progress?: FieldOf<R, number | undefined> | RecordField<R, number>;
  readonly baselineStart?: DateField<R> | TimeField<R>;
  readonly baselineEnd?: DateField<R> | TimeField<R>;
  /**
   * Saved plans of the task beyond that pair, each named by its `key`, which a `GanttOptions.baselines` entry draws.
   * Read only, and only for the entries that option lists. Never written.
   */
  readonly baselines?: FieldOf<R, readonly TaskBaseline[] | undefined> | RecordField<R, readonly TaskBaseline[]> | ((record: R, zone: string) => readonly TaskBaseline[] | undefined);
  readonly deadline?: DateField<R> | TimeField<R>;
  /** Whether a dated task or milestone is also drawn on each summary row above it. Never written. */
  readonly rollup?: FieldOf<R, boolean | undefined> | ((r: R) => boolean | undefined);
  /** Whether the record has children the store does not hold yet, which expanding it loads. Never written. */
  readonly hasUnloadedChildren?: FieldOf<R, boolean | undefined> | ((r: R) => boolean | undefined);
};

/** Where a task's bar goes. A summary spans its descendants unless it keeps its stored dates; a milestone has `end === start`. */
export interface TaskSpan {
  readonly kind: TaskKind;
  readonly start: Minute;
  readonly end: Minute;
  /**
   * The one date a leaf has when it lacks the other: `'end'` on a milestone, or a task without a duration, with an end
   * but no start, such as an issue with only a due date; `'start'` on a task with a start but no end and no duration.
   * Its span is that date alone (`start === end`), an edit writes only that date, and scheduling leaves it out.
   */
  readonly single?: 'start' | 'end';
  /** A split task's segments as read (`SegmentSpan.kept`), two or more, from `start` to `end`. */
  readonly segments?: readonly Segment[];
}

/** Which date an unscheduled leaf has alone (`TaskSpan.single`). An undated record and a summary have none. */
function singleOf(kind: TaskKind, start: Minute | undefined, end: Minute | undefined, duration: number | undefined): TaskSpan['single'] {
  if (!isUnscheduled(kind, start, end, duration)) return undefined;
  return start !== undefined ? 'start' : end !== undefined ? 'end' : undefined;
}

/** A dependency read from the successor's predecessors field. Its id is `${target}:${index}`, as in `autoSchedule`. */
export interface GanttLink {
  readonly id: string;
  readonly source: Id;
  readonly target: Id;
  readonly type: LinkType;
  /** Work minutes on the target's calendar, or what `lagUnit` says. */
  readonly lag: number;
  /** What `lag` counts where it is not work minutes. Absent for a work lag and for no lag. */
  readonly lagUnit?: 'elapsed' | 'percent';
}

/** Reads mapped fields of the user's records. Dates, durations and predecessors go through `times`. */
export interface TaskReader<R> {
  readonly fields: GanttFields<R>;
  readonly times: TaskTimes<R>;
  read<V>(record: R, field: keyof R | RecordField<R, V | undefined> | undefined): V | undefined;
  kind(record: R): TaskKind;
  /** The record's assignments; none without an `assignments` field. */
  assignments(record: R): readonly Assignment[];
  /**
   * The key of the calendar the record schedules on, as `autoSchedule` resolves it: its own calendar and its resources'
   * calendars, intersected, with no `assignments` field its own calendar alone. Resources that leave it no working time
   * in the week fall back to its own calendar. With neither, and `ancestors` given, its nearest ancestor's own calendar.
   */
  calendarKey(record: R): string | undefined;
  calendarOf(record: R): WorkCalendar;
  /** Whether the record is a task whose length is clock time (`fields.durationUnit` reads `elapsed`), so it names no calendar. */
  clocked(record: R): boolean;
  /** The given calendars and the merged ones `calendarKey` has made, for the engine. */
  readonly calendars: ReadonlyMap<string, WorkCalendar>;
  /** Reads later records on `next` instead. The reader itself stays, so what holds one follows (`Gantt.setCalendars`). */
  setCalendars(next: ScheduleCalendars): void;
  /** Whether the start field holds a date only, which reads as 00:00. */
  dateOnlyStart(record: R): boolean;
  /** Whether the dates the record holds, one or both, carry no time. */
  dateOnly(record: R): boolean;
}

/**
 * `zone` is where time fields are read and written. Default: the runtime's zone. `ancestors` looks records up by id for
 * calendar inheritance (`autoSchedule`'s `inheritCalendar`); without it a task with no calendar takes `calendar`.
 */
export function taskReader<R, U = unknown>(
  fields: GanttFields<R>,
  calendar: WorkCalendar,
  calendars?: ReadonlyMap<string, WorkCalendar>,
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  resources?: ResourceSource<U>,
  ancestors?: (id: Id) => R | undefined,
): TaskReader<R> {
  const read = readField as TaskReader<R>['read'];
  const assigned = fields.assignments === undefined ? undefined : assignmentField(fields.assignments);
  /** The calendars in force, which `setCalendars` replaces. */
  let fallback = calendar;
  let cals = taskCalendars(calendar, calendars, assigned && resources);
  const assignments = (r: R): readonly Assignment[] => assigned?.read(r) ?? [];
  const inherited = (r: R): string | undefined => {
    const seen = new Set<R>();
    for (let id = read<Id>(r, fields.parent); id !== undefined; ) {
      const a = ancestors!(id);
      if (a === undefined || seen.has(a)) return undefined;
      seen.add(a);
      const key = read<string>(a, fields.calendar);
      if (key !== undefined) return key;
      id = read<Id>(a, fields.parent);
    }
    return undefined;
  };
  /** Whether `r` is a task whose length is clock time, which schedules around the clock and names no calendar. */
  const clocked = (r: R) => read<TaskDurationUnit>(r, fields.durationUnit) === 'elapsed' && (read<TaskKind>(r, fields.kind) ?? 'task') === 'task';
  const calendarKey = (r: R): string | undefined => {
    if (clocked(r)) return undefined;
    const own = read<string>(r, fields.calendar);
    const key = assigned ? cals.key(own, assigned.read(r)) : own;
    const found = key !== own && key !== undefined && cals.calendars.has(key) && !cals.hasWork(key) ? own : key;
    return found ?? (ancestors ? inherited(r) : undefined);
  };
  const calendarOf = (r: R): WorkCalendar => {
    // A task whose length is clock time is measured, drawn and dragged on the clock, as the engine schedules it.
    if (clocked(r)) return elapsedCalendar;
    const key = calendarKey(r);
    return (key === undefined ? undefined : cals.calendars.get(key)) ?? fallback;
  };
  return {
    fields,
    times: taskTimes(fields, zone, calendarOf),
    read,
    kind: (r) => read<TaskKind>(r, fields.kind) ?? 'task',
    assignments,
    calendarKey,
    calendarOf,
    clocked,
    get calendars() {
      return cals.calendars;
    },
    setCalendars(next) {
      fallback = next.calendar;
      cals = taskCalendars(next.calendar, next.calendars, assigned && resources);
    },
    dateOnlyStart: (r) => typeof fields.start === 'object' && fields.start.read(r, zone)?.dateOnly === true,
    dateOnly(r) {
      const held = [fields.start, fields.end].flatMap((f) => (typeof f === 'object' ? (f.read(r, zone) ?? []) : []));
      return held.length > 0 && held.every((v) => v.dateOnly === true);
    },
  };
}

/**
 * The records `TaskTimes.active` reads inactive with their ancestors looked up in `source`, each ancestor read once.
 * None without `fields.active`.
 */
export function readInactive<R>(source: RowSource<R>, { fields, read, times }: TaskReader<R>): Set<Id> {
  const out = new Set<Id>();
  if (fields.active === undefined) return out;
  const own = (id: Id): boolean => {
    const r = source.get(id);
    return r === undefined || times.active(r);
  };
  // Most stores hold no inactive record: then no parent is read.
  if (source.ids().every(own)) return out;
  const known = new Map<Id, boolean>();
  const off = (id: Id): boolean => {
    const k = known.get(id);
    if (k !== undefined) return k;
    const r = source.get(id);
    if (r === undefined) return false;
    // A parent loop ends here; the engine reports it.
    known.set(id, false);
    const parent = read<Id>(r, fields.parent);
    const v = !times.active(r) || (parent !== undefined && off(parent));
    known.set(id, v);
    if (v) out.add(id);
    return v;
  };
  for (const id of source.ids()) off(id);
  return out;
}

/**
 * Bar spans of every record with a start date, and of every leaf with one date alone (`single`). A leaf's end is
 * its `end` field, or its start plus its duration in work time when only `duration` is mapped. A task with an end and
 * a duration but no start starts that duration in work time before its end. A summary spans its dated
 * descendants. With `'stored'`, a summary with its own start and end keeps them instead: a server may
 * compute them otherwise than from its children. A summary whose children all have no span has none, whatever dates it
 * holds: it is unscheduled, and no pass writes those dates. A childless summary keeps what it has. An inactive record
 * (`inactive`) keeps its own span and is left out of an active summary's.
 */
export function readSpans<R>(source: RowSource<R>, reader: TaskReader<R>, summaryDates: 'stored' | 'rollup', inactive = readInactive(source, reader)): Map<Id, TaskSpan> {
  const { fields, read, times } = reader;
  const out = new Map<Id, TaskSpan>();
  const children = new Map<Id, Id[]>();
  const summaries: Id[] = [];
  const stored = new Set<Id>();
  for (const id of source.ids()) {
    const r = source.get(id);
    if (r === undefined) continue;
    const parent = read<Id>(r, fields.parent);
    if (parent !== undefined && parent !== id) {
      const list = children.get(parent);
      if (list) list.push(id);
      else children.set(parent, [id]);
    }
    const kind = reader.kind(r);
    if (kind === 'summary') summaries.push(id);
    const duration = times.duration(r);
    const due = times.end(r);
    // A task with an end and a duration but no start is drawn back from its end; the start is never written.
    const start = times.start(r) ?? (kind === 'task' && due !== undefined && duration !== undefined ? reader.calendarOf(r).add(due, -duration) : undefined);
    const single = singleOf(kind, start, due, duration);
    if (single) {
      const at = single === 'end' ? due! : start!;
      out.set(id, { kind, start: at, end: at, single });
      continue;
    }
    if (start === undefined) continue;
    let end = kind === 'milestone' ? start : due;
    if (summaryDates === 'stored' && kind === 'summary' && end !== undefined) stored.add(id);
    if (end === undefined) end = reader.calendarOf(r).add(start, duration ?? 0);
    const split = fields.segments === undefined ? undefined : times.segments(r);
    out.set(id, { kind, start, end: end < start ? start : end, ...(split?.segments && { segments: split.kept }) });
  }
  const done = new Set<Id>();
  const roll = (id: Id, path: Set<Id>): TaskSpan | undefined => {
    if (done.has(id) || path.has(id)) return out.get(id);
    path.add(id);
    let lo = Infinity;
    let hi = -Infinity;
    const kids = children.get(id);
    for (const k of kids ?? []) {
      const s = roll(k, path);
      if (!s || (inactive.has(k) && !inactive.has(id))) continue;
      lo = Math.min(lo, s.start);
      hi = Math.max(hi, s.end);
    }
    path.delete(id);
    done.add(id);
    const kind = out.get(id)?.kind;
    if (kind === 'task' || kind === 'milestone') return out.get(id);
    if (lo <= hi) {
      if (!stored.has(id)) out.set(id, { kind: 'summary', start: lo as Minute, end: hi as Minute });
    } else if (kids) out.delete(id);
    return out.get(id);
  };
  for (const id of summaries) roll(id, new Set());
  return out;
}

/**
 * For each summary, the dated tasks and milestones under it at any depth whose `rollup` field is true, in store order.
 * Collapsing changes nothing here: rows are not read. An inactive record is rolled up nowhere.
 */
export function readRollups<R>(source: RowSource<R>, reader: TaskReader<R>, spans: ReadonlyMap<Id, TaskSpan>, inactive = readInactive(source, reader)): Map<Id, Id[]> {
  const out = new Map<Id, Id[]>();
  const { fields, read } = reader;
  const flag = fields.rollup;
  if (flag === undefined || fields.parent === undefined) return out;
  for (const [id, span] of spans) {
    if (span.kind === 'summary' || inactive.has(id)) continue;
    const r = source.get(id);
    if (r === undefined || (typeof flag === 'function' ? flag(r) : read<boolean>(r, flag)) !== true) continue;
    const seen = new Set<Id>([id]);
    for (let p = read<Id>(r, fields.parent); p !== undefined && !seen.has(p); ) {
      seen.add(p);
      const a = source.get(p);
      if (a === undefined) break;
      if (reader.kind(a) === 'summary') {
        const list = out.get(p);
        if (list) list.push(id);
        else out.set(p, [id]);
      }
      p = read<Id>(a, fields.parent);
    }
  }
  return out;
}

/** Which summaries `summaryProgress` counts, and the index it reaches the tasks under them through. */
export interface SummaryScope {
  readonly wanted: ReadonlySet<Id>;
  /** `taskChildren` of the same records. */
  readonly children: ReadonlyMap<Id, readonly Id[]>;
}

/** Each record's children by `fields.parent`, in store order. What `summaryProgress` walks down inside a `SummaryScope`. */
export function taskChildren<R>(source: RowSource<R>, reader: TaskReader<R>): Map<Id, Id[]> {
  const { fields, read } = reader;
  const out = new Map<Id, Id[]>();
  if (fields.parent === undefined) return out;
  for (const id of source.ids()) {
    const r = source.get(id);
    const p = r === undefined ? undefined : read<Id>(r, fields.parent);
    if (p === undefined) continue;
    const list = out.get(p);
    if (list) list.push(id);
    else out.set(p, [id]);
  }
  return out;
}

/** The records under `scope.wanted` at any depth, the summaries themselves left out. A cycle is walked once. */
function under(scope: SummaryScope): Set<Id> {
  const out = new Set<Id>();
  const stack = [...scope.wanted];
  const seen = new Set<Id>(stack);
  while (stack.length > 0) {
    for (const c of scope.children.get(stack.pop()!) ?? []) {
      if (seen.has(c)) continue;
      seen.add(c);
      out.add(c);
      stack.push(c);
    }
  }
  return out;
}

/**
 * Each summary's progress, 0 to 1: the dated tasks under it at any depth (only a summary has children), each weighted by its work minutes on its
 * own calendar (a split task's are those of its segments), progress read 0 when absent and clamped to 0..1. Milestones,
 * undated tasks and the summaries' own values count for nothing. A summary whose leaves hold no work has none, and
 * without a `progress` field no summary has one. An inactive task counts only for the inactive summaries above it.
 * `only` counts the summaries it names and leaves the rest out of the result, reading the tasks under them through its
 * index rather than every record. A summary's value is the same either way: it is the sum of the tasks under it alone.
 */
export function summaryProgress<R>(source: RowSource<R>, reader: TaskReader<R>, spans: ReadonlyMap<Id, TaskSpan>, inactive = readInactive(source, reader), only?: SummaryScope): Map<Id, number> {
  const { fields, read } = reader;
  const sums = new Map<Id, [work: number, done: number]>();
  const out = new Map<Id, number>();
  if (fields.progress === undefined || fields.parent === undefined) return out;
  // One set for the whole pass, cleared per task: the walk below allocated one for each of them.
  const seen = new Set<Id>();
  for (const id of only ? under(only) : spans.keys()) {
    const span = spans.get(id);
    if (span?.kind !== 'task') continue;
    const r = source.get(id)!;
    // The task's work and its done share, counted on the first summary that wants them: with `only` most tasks the walk
    // passes have none, and their calendar is the cost this pass is made of.
    let work = -1;
    let done = 0;
    seen.clear();
    seen.add(id);
    for (let p = read<Id>(r, fields.parent); p !== undefined && !seen.has(p); ) {
      seen.add(p);
      const a = source.get(p);
      if (a === undefined || (inactive.has(id) && !inactive.has(p))) break;
      if (reader.kind(a) === 'summary' && (only === undefined || only.wanted.has(p))) {
        if (work < 0) {
          const cal = reader.calendarOf(r);
          work = span.segments ? span.segments.reduce((x, s) => x + cal.workBetween(s.start, s.end), 0) : cal.workBetween(span.start, span.end);
          done = work * Math.min(Math.max(read<number>(r, fields.progress) ?? 0, 0), 1);
        }
        const s = sums.get(p);
        if (s) (s[0] += work), (s[1] += done);
        else sums.set(p, [work, done]);
      }
      p = read<Id>(a, fields.parent);
    }
  }
  for (const [id, [work, done]] of sums) if (work > 0) out.set(id, done / work);
  return out;
}

/** Whether a task's dates carry no time. A summary's come from its children, so its first dated one answers. */
export function dateOnlyOf<R>(id: Id, r: R, source: RowSource<R>, reader: TaskReader<R>, spans: ReadonlyMap<Id, TaskSpan>, kids: () => ReadonlyMap<Id, readonly Id[]>): boolean {
  if (reader.kind(r) !== 'summary' || reader.times.minute(reader.fields.start, r) !== undefined) return reader.dateOnly(r);
  for (const k of kids().get(id) ?? []) if (spans.has(k)) return dateOnlyOf(k, source.get(k) as R, source, reader, spans, kids);
  return false;
}

/** A group row's span. `until` is the minute after its last day, where every member holds dates without a time. */
export interface GroupSpan {
  start: Minute;
  end: Minute;
  until?: Minute;
}

/** What `GanttMessages.groupDates` takes for a group. */
export const groupText = (g: GroupSpan): [start: Minute, end: Minute, dateOnly: boolean] => [g.start, g.until ?? g.end, g.until !== undefined];

/**
 * Each group row's span: the earliest start to the latest end of the dated tasks under it, by the
 * `deriveRows` group key. A record is grouped by its root's values. A group whose members have no dates has none.
 */
export function readGroupSpans<R>(source: RowSource<R>, reader: TaskReader<R>, spans: ReadonlyMap<Id, TaskSpan>, levels: readonly GroupLevel<R>[]): Map<string, GroupSpan> {
  const out = new Map<string, GroupSpan>();
  const timed = new Set<string>();
  const untils = new Map<string, Minute>();
  const parent = reader.fields.parent;
  const keysOf = new Map<Id, string[]>();
  const rootOf = (id: Id): Id => {
    const seen = new Set<Id>();
    let at = id;
    while (parent !== undefined && !seen.has(at)) {
      seen.add(at);
      const p = reader.read<Id>(source.get(at)!, parent);
      if (p === undefined || source.get(p) === undefined) break;
      at = p;
    }
    return at;
  };
  for (const [id, span] of spans) {
    const root = rootOf(id);
    let keys = keysOf.get(root);
    if (!keys) {
      const r = source.get(root)!;
      const path: unknown[] = [];
      keys = levels.map((l) => (path.push(l.value(r)), JSON.stringify(path)));
      keysOf.set(root, keys);
    }
    const r = source.get(id)!;
    // A summary without dates of its own has those of its tasks, which are read themselves.
    const rolled = span.kind === 'summary' && reader.times.minute(reader.fields.start, r) === undefined;
    const days = rolled || reader.dateOnly(r);
    // A point is the midnight its day begins at, the lone end of a task the one its day ends at.
    const until = (span.end === span.start && span.single !== 'end' ? span.end + 1440 : span.end) as Minute;
    for (const k of keys) {
      const g = out.get(k);
      if (!g) out.set(k, { start: span.start, end: span.end });
      else {
        if (span.start < g.start) g.start = span.start;
        if (span.end > g.end) g.end = span.end;
      }
      if (!days) timed.add(k);
      else if (!rolled) untils.set(k, Math.max(untils.get(k) ?? until, until) as Minute);
    }
  }
  for (const [k, until] of untils) if (!timed.has(k)) out.get(k)!.until = until;
  return out;
}

const SIDES = { SNET: 'after', FNET: 'after', SNLT: 'before', FNLT: 'before', MSO: 'fixed', MFO: 'fixed' } as const;

/** Where a dated constraint holds its task: at or `after` its date, at or `before` it, or `fixed` on it; undated, none. */
export const constraintSide = (c: Constraint | undefined): (typeof SIDES)[keyof typeof SIDES] | undefined => (c && 'date' in c ? SIDES[c.type] : undefined);

/**
 * What the app knows about a predecessor whose task the store does not hold, as `GanttOptions.unloaded` answers.
 * With nothing but the id, the waiting task is only marked. A `name` names it, `start` and `end` draw it muted, and
 * `limit` makes those dates hold the waiting task in the schedule.
 */
export interface UnloadedTask {
  /** What to call it. Default: its id as text. */
  readonly name?: string;
  readonly start?: Minute;
  readonly end?: Minute;
  /** Holds the waiting task at the link's distance from these dates. Needs both dates; ignored without them. */
  readonly limit?: boolean;
}

/** What the Gantt asks the app about a predecessor it cannot find. */
export type UnloadedReader = (id: Id) => UnloadedTask | undefined;

/** A predecessor with no record, with `at`, its place in the record's whole list, which is what names its link. */
export interface UnloadedPredecessor {
  readonly at: number;
  readonly predecessor: Predecessor;
}

/**
 * Each record's predecessors whose task the store does not hold, in the record's own order. A record waiting for
 * none is left out, so an empty map says every link has both ends. These are the links `readLinks` cannot make, and
 * each carries the index `readLinks` would have numbered it by, so the two never give one link id to two links.
 */
export function unloadedPredecessors<R>(source: RowSource<R>, { fields, times }: TaskReader<R>): Map<Id, UnloadedPredecessor[]> {
  const out = new Map<Id, UnloadedPredecessor[]>();
  if (fields.predecessors === undefined) return out;
  for (const id of source.ids()) {
    const r = source.get(id);
    if (r === undefined) continue;
    const missing: UnloadedPredecessor[] = [];
    times.predecessors(r)?.forEach((p, at) => {
      if (source.get(p.source) === undefined) missing.push({ at, predecessor: p });
    });
    if (missing.length) out.set(id, missing);
  }
  return out;
}

/** Links from every record's predecessors field. A source that is not in the store is skipped. */
export function readLinks<R>(source: RowSource<R>, { fields, times }: TaskReader<R>): GanttLink[] {
  const out: GanttLink[] = [];
  if (fields.predecessors === undefined) return out;
  for (const id of source.ids()) {
    const r = source.get(id);
    const preds: readonly Predecessor[] | undefined = r === undefined ? undefined : times.predecessors(r);
    preds?.forEach((p, i) => {
      if (source.get(p.source) !== undefined) out.push({ id: `${String(id)}:${i}`, source: p.source, target: id, type: p.type ?? 'FS', lag: p.lag ?? 0, ...(p.lag && p.lagUnit && p.lagUnit !== 'work' && { lagUnit: p.lagUnit }) });
    });
  }
  return out;
}

export interface CriticalOptions {
  readonly calendar: WorkCalendar;
  /** Default: plan forward from the earliest start. */
  readonly project?: ProjectAnchor;
  /**
   * What the app knows about a predecessor whose task the store does not hold. One that answers `limit` with both
   * dates joins the pass as a task pinned there, so the tasks waiting for it keep their distance; the rest are not
   * in the pass at all, as before this option existed.
   */
  readonly unloaded?: UnloadedReader;
  /** Which tasks are critical (`ScheduleInput.critical`). Default no slack. */
  readonly critical?: CriticalMeasure;
  /** The status date of a project without one in `statusDates`. Read only with `statusDates`. */
  readonly statusDate?: Minute;
  /** The status date of each project. With it the pass also reads what has happened (`ScheduleTask.actual`). */
  readonly statusDates?: ReadonlyMap<string | number, Minute>;
}

/** The project key a record holds itself. */
export const ownProject = <R>(r: R, { fields, read }: TaskReader<R>): string | number | undefined =>
  typeof fields.projectKey === 'function' ? fields.projectKey(r) : read<string | number>(r, fields.projectKey);

/** The project of a record as the engine takes it: its own key, or its nearest ancestor's that has one. */
export function projectOf<R>(source: Pick<RowSource<R>, 'get'>, reader: TaskReader<R>, id: Id): string | number | undefined {
  const seen = new Set<Id>();
  for (let at: Id | undefined = id; at !== undefined && !seen.has(at); ) {
    seen.add(at);
    const r = source.get(at);
    if (r === undefined) return undefined;
    const key = ownProject(r, reader);
    if (key !== undefined) return key;
    at = reader.read<Id>(r, reader.fields.parent);
  }
  return undefined;
}

/** Rows `[from, to)` that share one status date; `project` where the date is that project's own. */
export interface StatusRun {
  readonly from: number;
  readonly to: number;
  readonly at: Minute;
  readonly project?: string | number;
}

/** The status date of each row of `[from, to)`, neighbours of one project joined and rows without a date left out. */
export function statusRuns(from: number, to: number, of: (row: number) => { readonly at: Minute | null; readonly project?: string | number }): StatusRun[] {
  const out: { from: number; to: number; at: Minute; project?: string | number }[] = [];
  for (let i = from; i < to; i++) {
    const { at, project } = of(i);
    const last = out.at(-1);
    if (at === null) continue;
    if (last?.to === i && last.at === at && last.project === project) last.to = i + 1;
    else out.push({ from: i, to: i + 1, at, ...(project !== undefined && { project }) });
  }
  return out;
}

/**
 * Runs the engine over the store as it stands, with `gaps: 'preserve'`, for critical path and slack. Tasks stay
 * at their current dates unless a link or constraint is broken, so on a store `autoSchedule` maintains the result
 * is the store's own schedule. The engine computes slack from data alone. A
 * record `isUnscheduled` judges so, a leaf with one date alone (`TaskSpan.single`) or none, is left out, as in
 * `autoSchedule`, and so are an inactive record (`readInactive`) and a summary whose leaves all are. With a
 * `projectKey` field each project is measured against its own span, so a store holding several keeps each one's
 * critical path; without one the store is one project, as before.
 */
export function scheduleStore<R>(source: RowSource<R>, reader: TaskReader<R>, links: readonly GanttLink[], options: CriticalOptions): ScheduleResult<Id, string> | null {
  const { fields, read, times } = reader;
  const tasks: ScheduleTask<Id>[] = [];
  const inactive = readInactive(source, reader);
  let first = Infinity;
  for (const id of source.ids()) {
    const r = source.get(id);
    if (r === undefined) continue;
    const start = times.start(r);
    const end = times.end(r);
    const parent = read<Id>(r, fields.parent);
    const constraint = read<Constraint>(r, fields.constraint);
    const secondConstraint = read<Constraint>(r, fields.secondConstraint);
    const calendar = reader.calendarKey(r);
    const kind = reader.kind(r);
    const projectKey = ownProject(r, reader);
    const actual = options.statusDates && times.actual(r);
    if (start !== undefined) first = Math.min(first, start);
    const base = {
      id,
      ...(parent !== undefined && { parent }),
      ...(projectKey !== undefined && { projectKey }),
      ...(constraint !== undefined && { constraint }),
      ...(secondConstraint !== undefined && { secondConstraint }),
      ...(calendar !== undefined && { calendar }),
      ...(start !== undefined && { start }),
      ...(end !== undefined && { end }),
      ...(actual && { actual }),
      ...((inactive.has(id) || isUnscheduled(kind, start ?? actual?.start, end ?? actual?.end, times.duration(r))) && { unscheduled: true }),
      ...(start !== undefined && times.manual(r) && { fixedStart: start }),
    };
    let duration = times.duration(r);
    if (kind !== 'task') {
      tasks.push(kind === 'summary' && duration !== undefined ? { ...base, kind, duration } : { ...base, kind });
      continue;
    }
    const split = fields.segments === undefined ? undefined : times.segments(r)?.segments;
    if (split) {
      tasks.push({ ...base, kind, segments: split });
      continue;
    }
    if (duration === undefined && start !== undefined && end !== undefined) duration = Math.max(0, reader.calendarOf(r).workBetween(start, end));
    tasks.push({ ...base, kind, duration: duration ?? 0 });
  }
  const engineLinks: ScheduleLink<Id, string>[] = links.map((l) => ({ id: l.id, source: l.source, target: l.target, type: l.type, ...(l.lag !== 0 && { lag: l.lag, ...(l.lagUnit && { lagUnit: l.lagUnit }) }) }));
  // A stand-in for each unloaded predecessor the app holds to its dates, pinned by `fixedStart` so the pass moves
  // the tasks waiting for it and never it. The others stay out, so a Gantt that answers nothing schedules as before.
  const stand = new Map<Id, UnloadedTask>();
  if (options.unloaded) {
    for (const [id, waits] of unloadedPredecessors(source, reader)) {
      for (const { at, predecessor: p } of waits) {
        const u = stand.get(p.source) ?? options.unloaded(p.source);
        if (!u?.limit || u.start === undefined || u.end === undefined) continue;
        stand.set(p.source, u);
        // Numbered by the predecessor's place in the whole list, as `readLinks` numbers the ones it can make.
        engineLinks.push({ id: `${String(id)}:${at}`, source: p.source, target: id, type: p.type ?? 'FS', ...(p.lag && { lag: p.lag, ...(p.lagUnit && p.lagUnit !== 'work' && { lagUnit: p.lagUnit }) }) });
      }
    }
    for (const [id, u] of stand) {
      first = Math.min(first, u.start!);
      tasks.push({ id, kind: 'task', start: u.start!, end: u.end!, fixedStart: u.start!, duration: Math.max(0, options.calendar.workBetween(u.start!, u.end!)) });
    }
  }
  const project = options.project ?? (Number.isFinite(first) ? { start: first as Minute } : null);
  if (!project) return null;
  const result = schedule({ tasks, links: engineLinks, project, calendar: options.calendar, calendars: reader.calendars, gaps: 'preserve', ...(options.critical && { critical: options.critical }), ...(options.statusDates && { statusDates: options.statusDates, ...(options.statusDate !== undefined && { statusDate: options.statusDate }) }) });
  // A stand-in is not a task of the store, so it is taken out of the answer: an app that walks `tasks` and looks each
  // id up finds every one of them. Its link ids stay, named after the waiting task, which the store does hold.
  if (!stand.size || !result.ok) return result;
  return {
    ...result,
    tasks: new Map([...result.tasks].filter(([id]) => !stand.has(id))),
    changed: result.changed.filter((id) => !stand.has(id)),
    conflicts: result.conflicts.filter((c) => !stand.has(c.task)),
  };
}

/**
 * The dates a full scheduling pass (`scheduleStore`) gives each scheduled record whose stored start or end reads
 * otherwise. A dated record with no end gets none, and undated records stay undated, except a summary with no start
 * whose children are scheduled: it takes their span, end included, as `autoSchedule` writes it. A task with
 * segments is judged by its segments as read and gets them as placed, with its start, end and duration written where a
 * field holds one. A summary whose dates move gets the work between them as its duration, where its duration field
 * holds one.
 */
export function datesToFix<R>(source: RowSource<R>, reader: TaskReader<R>, result: Extract<ScheduleResult<Id, string>, { ok: true }>): Map<Id, TaskDates> {
  const { times } = reader;
  const out = new Map<Id, TaskDates>();
  for (const [id, t] of result.tasks) {
    const r = source.get(id);
    if (r === undefined) continue;
    const undated = times.start(r) === undefined;
    if (undated && t.cause.kind !== 'children') continue;
    const read = times.segments(r);
    const at: TaskDates = read
      ? { start: t.start, end: t.end, duration: read.duration, segments: { segments: t.segments ?? [{ start: t.start, end: t.end }] } }
      : { start: t.start, ...((undated || times.end(r) !== undefined) && { end: t.end }) };
    if (!times.differs(r, at)) continue;
    const summary = reader.kind(r) === 'summary' && times.duration(r) !== undefined;
    out.set(id, summary ? { ...at, duration: reader.calendarOf(r).workBetween(t.start, t.end) } : at);
  }
  return out;
}

const pad = (n: number, w = 2): string => String(n).padStart(w, '0');

/** `YYYY-MM-DD HH:mm`, the locale-neutral form used in accessible names. */
export function formatMinute(t: Minute): string {
  const c = civilFromMinute(t);
  return `${pad(c.year, 4)}-${pad(c.month)}-${pad(c.day)} ${pad(c.hour)}:${pad(c.minute)}`;
}

/**
 * Work minutes as `2d 4h 30m`, a day being `minutesPerDay` work minutes, in the letters of `units` (the time editor's
 * `messages.units`, English by default). Zero parts are left out; zero is `0m`.
 */
export function formatWorkDuration(work: number, minutesPerDay = 480, units: DurationUnits = TIME_MESSAGES.units): string {
  return formatSignedDuration(work, minutesPerDay, units);
}

/**
 * Work minutes as one unit with a decimal fraction: `1.5d`, `2.25h`, a day being `minutesPerDay` work minutes, the
 * unit written as its letter in `units`. The whole minutes (half away from zero) get the fewest decimals whose text
 * reads back as those minutes, so `1.5d` and not `1.50d`, and 487 minutes `1.015d`; zero is `0d` or `0h`.
 * A value that is no finite number is `''`.
 */
export function formatDecimalDuration(work: number, unit: 'd' | 'h', minutesPerDay = 480, units: DurationUnits = TIME_MESSAGES.units): string {
  if (!Number.isFinite(work)) return '';
  const whole = Math.round(Math.abs(work));
  const per = unit === 'd' ? minutesPerDay : 60;
  let k = 0;
  while (k < 20 && Math.round(Number((whole / per).toFixed(k)) * per) !== whole) k++;
  return `${whole && work < 0 ? '-' : ''}${(whole / per).toFixed(k)}${units[unit]}`;
}

/** The fiscal year and quarter a cell at `start` is in, the year as the calendar year it starts in. */
function fiscalAt(start: Minute, yearStart: number): { readonly year: number; readonly quarter: number } {
  const { year, month } = civilFromMinute(start);
  return { year: month < yearStart ? year - 1 : year, quarter: Math.floor(((month - yearStart + 12) % 12) / 3) + 1 };
}

/**
 * Header cell text by unit, numeric and locale-neutral: `2026`, `2026 Q4`, `2026-11`, `11-02` (week start), `02`, `08`,
 * `08:15`. A fiscal year that starts past January names both its years: `2026/27`, `2026/27 Q1`.
 */
export function scaleLabel(unit: TimeUnit, start: Minute, yearStart = 1): string {
  const c = civilFromMinute(start);
  if (yearStart !== 1 && (unit === 'year' || unit === 'quarter')) {
    const f = fiscalAt(start, yearStart);
    return `${f.year}/${pad((f.year + 1) % 100)}${unit === 'quarter' ? ` Q${f.quarter}` : ''}`;
  }
  switch (unit) {
    case 'year':
      return String(c.year);
    case 'quarter':
      return `${c.year} Q${Math.floor((c.month - 1) / 3) + 1}`;
    case 'month':
      return `${c.year}-${pad(c.month)}`;
    case 'week':
      return `${pad(c.month)}-${pad(c.day)}`;
    case 'day':
      return pad(c.day);
    case 'hour':
      return pad(c.hour);
    case 'minute':
      return `${pad(c.hour)}:${pad(c.minute)}`;
  }
}

/** The parts each header row shows in a locale: as `scaleLabel`, in the locale's words and order. */
const SCALE_FIELDS: Readonly<Record<TimeUnit, DateFields>> = {
  year: { year: 'numeric' },
  quarter: { year: 'numeric' },
  month: { year: 'numeric', month: 'short' },
  week: { month: 'numeric', day: 'numeric' },
  day: { day: 'numeric' },
  hour: { hour: 'numeric' },
  minute: { hour: 'numeric', minute: '2-digit' },
};

/**
 * Header cell text in `o`'s locale, hour cycle and calendar, by unit: the `Intl` text of the cell start (`Nov 2026`,
 * `8 AM`), and for a quarter `quarterText` of its number and its year in that calendar. No calendar is Gregorian, as the cells are.
 */
export function scaleText(o: Omit<DateTextOptions, 'timeZone'>, quarterText = (quarter: string, year: string): string => `${year} Q${quarter}`): (unit: TimeUnit, start: Minute, yearStart?: number) => string {
  const t = { ...o, calendarSystem: o.calendarSystem ?? 'gregory' };
  const formats: Partial<Record<TimeUnit, Intl.DateTimeFormat>> = {};
  const month = dateText({ locale: 'en-US', calendarSystem: t.calendarSystem }, { month: 'numeric' });
  const number = new Intl.NumberFormat(o.locale);
  const digits = (n: number, minimumIntegerDigits: number): string => new Intl.NumberFormat(o.locale, { useGrouping: false, minimumIntegerDigits }).format(n);
  return (unit, start, yearStart = 1) => {
    if (yearStart !== 1 && (unit === 'year' || unit === 'quarter')) {
      const f = fiscalAt(start, yearStart);
      const year = `${digits(f.year, 1)}/${digits((f.year + 1) % 100, 2)}`;
      return unit === 'quarter' ? quarterText(digits(f.quarter, 1), year) : year;
    }
    const ms = start * 60_000;
    const text = (formats[unit] ??= dateText(t, SCALE_FIELDS[unit])).format(ms);
    return unit === 'quarter' ? quarterText(number.format(Math.ceil(Number.parseInt(month.format(ms), 10) / 3)), text) : text;
  };
}

/**
 * The zoom levels a Gantt on `calendarSystem` shows. With a calendar each is drawn by `timeScale` once here, so a level it
 * cannot draw throws RangeError at creation and not on zoom, and the default levels leave out `quarter` on a calendar
 * without quarters; a quarter row in `given` throws. `fiscalYearStart` goes into the rows that read it and do not say
 * their own, so whatever cuts or snaps to a cell reads the same year.
 */
export function zoomLevelsOn(given: readonly ZoomLevel[] | undefined, calendarSystem: string | undefined, fiscalYearStart?: number): readonly ZoomLevel[] {
  if (fiscalYearStart !== undefined && fiscalYearStart !== 1) {
    given = (given ?? ZOOM_LEVELS).map((z) => ({ ...z, rows: z.rows.map((u) => ({ fiscalYearStart, ...u })) }));
  }
  if (calendarSystem === undefined) return given ?? ZOOM_LEVELS;
  const draw = (zoom: ZoomLevel): unknown => timeScale({ start: 0 as Minute, end: 1 as Minute, zoom, calendarSystem });
  const drawn = (zoom: ZoomLevel): boolean => {
    try {
      return Boolean(draw(zoom));
    } catch {
      return false;
    }
  };
  const levels = given ?? ZOOM_LEVELS.filter((z) => z.name !== 'quarter' || drawn(z));
  levels.forEach(draw);
  return levels;
}

/**
 * The zoom that shows `span` across `room` px: the finest of `levels` (finest first) the span fits at, its density raised
 * until the span fills the room, but never past the finest level's. A span too wide for the last level squeezes that one.
 */
export function fitZoom(levels: readonly ZoomLevel[], span: Omit<ScaleOptions, 'zoom'>, room: number): { readonly level: number; readonly pxPerDay: number } {
  const finest = levels[0]!.pxPerDay;
  for (let level = 0; ; level++) {
    const zoom = levels[level]!;
    // Measured on the level's own cells: which time `hideNonWorking` folds away depends on them.
    const width = span.end > span.start ? scaleWidth(timeScale({ ...span, zoom })) : 0;
    const pxPerDay = Math.min(finest, width > 0 ? (zoom.pxPerDay * room) / width : Infinity);
    if (pxPerDay >= zoom.pxPerDay || level === levels.length - 1) return { level, pxPerDay };
  }
}

/**
 * Record `r` with its dates moved by `work` working minutes, as a summary drag moves each dated record under it.
 * A record with only an end gets only its end moved; a split task's segments move as one block. `r` itself when it
 * has no date or nothing changes.
 */
export function shiftMember<R>(reader: TaskReader<R>, r: R, work: number): R {
  const { times } = reader;
  const start = times.start(r);
  const cal = reader.calendarOf(r);
  const split = reader.fields.segments === undefined ? undefined : times.segments(r);
  if (split?.segments) {
    const segments = shiftSegments(cal, split.kept, work);
    return times.write(r, { segments: { segments }, start: segments[0]!.start, end: segments.at(-1)!.end, duration: split.duration });
  }
  const end = times.end(r);
  if (start === undefined) return end === undefined ? r : times.write(r, { end: shiftWork(cal, end, work) });
  // A date-only start reads as 00:00, outside working time; from there `shiftWork` would treat it as an end. A minute
  // the record holds keeps its own side: a milestone at 17:00 is an end, and snapping only its start would split it.
  const from = reader.dateOnlyStart(r) ? cal.next(start) : start;
  return times.write(r, { start: shiftWork(cal, from, work), ...(end !== undefined && { end: shiftWork(cal, end, work) }) });
}

/** Where the whole day of `t` lies on `scale`, kept inside it; width 0 when the scale shows none of it. */
export function dayBox(scale: TimeScale, t: Minute): { readonly x: number; readonly width: number } {
  const from = Math.floor(t / MINUTES_PER_DAY) * MINUTES_PER_DAY;
  const { x, width } = spanX(scale, from, from + MINUTES_PER_DAY);
  const left = Math.max(0, x);
  return { x: left, width: Math.max(0, Math.min(scaleWidth(scale), x + width) - left) };
}

/** A started task with no count of the work left and no status date: a mark this wide at its actual start. */
export const ACTUAL_MARK = 4;

/**
 * `auto` with its fixed sides from `range`, each at the edge of its cell of `unit`. A range that leaves nothing is one
 * cell wide.
 */
export function fixedRange(auto: { readonly start: Minute; readonly end: Minute }, range: { readonly from?: Minute; readonly to?: Minute } | undefined, unit: UnitStep, weekStart: number, calendarSystem?: string): { readonly start: Minute; readonly end: Minute } {
  const cell = (t: Minute): Minute => unitStart(unit, t, weekStart, calendarSystem);
  let start = range?.from === undefined ? auto.start : cell(range.from);
  let end = range?.to === undefined ? auto.end : cell(range.to) === range.to ? range.to : addUnits(unit, cell(range.to), 1, calendarSystem);
  if (end <= start) {
    if (range?.from === undefined) start = addUnits(unit, end, -1, calendarSystem);
    else end = addUnits(unit, start, 1, calendarSystem);
  }
  return { start, end };
}

/** What the progress line reads of one row: the parts of `BarInfo` that say when the task is and what is done. */
export interface ProgressPoint {
  readonly kind: TaskSpan['kind'];
  readonly start: Minute;
  readonly end: Minute;
  readonly progress?: number;
  readonly actualStart?: Minute;
  readonly actualEnd?: Minute;
  readonly remaining?: number;
  readonly inactive?: boolean;
  /** A split task's segments. */
  readonly parts?: readonly Segment[];
}

/**
 * The content x the work of a task has reached, against the status date: before the line in time when it is behind,
 * past it when it is ahead, and `undefined` when it is on it. On the line are a finished task due by then, a task that
 * is not due to start and has not, and a row that carries no work of its own, a summary or an inactive one.
 */
function reachedX(scale: TimeScale, p: ProgressPoint, calendar: WorkCalendar, statusDate: Minute): number | undefined {
  if (p.kind === 'summary' || p.inactive) return undefined;
  const share = p.actualEnd !== undefined ? 1 : p.progress;
  if (share !== undefined && share >= 1) {
    const end = p.actualEnd ?? p.end;
    return end > statusDate ? xOf(scale, end) : undefined;
  }
  if (!share && p.actualStart === undefined) return p.start < statusDate ? xOf(scale, p.start) : undefined;
  // With no share given, what the actual dates say, as the band of the work done has it.
  if (share === undefined) return xOf(scale, actualReach({ start: p.actualStart!, ...(p.remaining !== undefined && { remaining: p.remaining }) }, p, calendar, statusDate).to);
  // Along the bar as drawn, so the line meets the end of its progress fill: across a split task that is its work done.
  const parts = (p.parts ?? [p]).map((s) => ({ s, work: p.parts ? calendar.workBetween(s.start, s.end) : 1 }));
  let left = Math.max(share, 0) * parts.reduce((sum, { work }) => sum + work, 0);
  const { s, work } = parts.find(({ work }) => (left <= work ? true : ((left -= work), false))) ?? parts.at(-1)!;
  const x = xOf(scale, s.start);
  return x + (xOf(scale, s.end) - x) * (work ? Math.min(left / work, 1) : 1);
}

/**
 * The progress line as `[x, y]` points, down the status date and out to where each task of rows `[from, to)` has
 * reached at the middle of its row. One function for the screen and the output, so both draw one line.
 */
export function progressLine(scale: TimeScale, statusDate: Minute, from: number, to: number, rowHeight: number, at: (row: number) => { readonly point: ProgressPoint; readonly calendar: WorkCalendar } | undefined): (readonly [x: number, y: number])[] {
  const x0 = xOf(scale, statusDate);
  const out: [number, number][] = [[x0, from * rowHeight]];
  for (let i = from; i < to; i++) {
    const row = at(i);
    const x = row && reachedX(scale, row.point, row.calendar, statusDate);
    if (x !== undefined && x !== x0) out.push([x0, i * rowHeight], [x, (i + 0.5) * rowHeight], [x0, (i + 1) * rowHeight]);
  }
  out.push([x0, to * rowHeight]);
  return out;
}

/**
 * How far along a bar the work has reached, for the band that draws what the task has done. A finished task reaches
 * its actual end. One under way reaches the work it has done, which is its length less what is left; with no count
 * of what is left it reaches the status date, where the engine puts it. With neither, nothing says how far it has
 * got, so the band is a mark at its start and the picture claims no more than the data holds.
 */
export function actualReach(actual: Actual, span: { readonly start: Minute; readonly end: Minute }, calendar: WorkCalendar, statusDate: Minute | null): { readonly to: Minute; readonly known: boolean } {
  if (actual.end !== undefined) return { to: actual.end, known: true };
  if (actual.remaining !== undefined) return { to: calendar.add(actual.start, Math.max(0, calendar.workBetween(span.start, span.end) - actual.remaining)), known: true };
  if (statusDate !== null) return { to: (statusDate < span.end ? Math.max(actual.start, statusDate) : span.end) as Minute, known: true };
  return { to: actual.start, known: false };
}
