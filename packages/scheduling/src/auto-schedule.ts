import type { Change, Draft, FieldOf, Id, RecordField, Store } from '@flowact/data';
import { elapsedCalendar, type WorkCalendar } from './calendar.ts';
import { assignmentField, taskCalendars, type Assignment, type AssignmentField, type Capacity, type ResourceSource } from './resources.ts';
import { planLeveling, type LevelPlan, type LevelRefusal, type LevelRequest, type LevelResult, type LevelSource, type LevelTrial } from './level.ts';
import { Engine, type Conflict, type Constraint, type Cycle, type LagUnit, type LinkType, type ProjectAnchor, type ScheduleInput, type ScheduleLink, type ScheduleTask, type TaskDurationUnit } from './schedule.ts';
import type { TimeField } from '@flowact/time';
import { shiftSegments, type Segment, type SegmentField, type SegmentSpan } from './segments.ts';
import { asMinute, type Minute } from './time.ts';
import { taskTimes, type TaskDates, type WorkDuration } from './times.ts';
import { finishOf, positionOf, rateOf, ratesFrom, scaled, shapeKey, solveFor, workBelow, workOf, type FixedValue } from './effort.ts';

/** The value of `field` in `r`: a key reads itself, an accessor reads through. */
export function readField<R, V>(r: R, field: keyof R | RecordField<R, V | undefined> | undefined): V | undefined {
  if (field === undefined) return undefined;
  return typeof field === 'object' ? field.read(r) : (r[field] as V | undefined);
}

/** `r` with `value` at `field`: a key is set, or removed for `undefined`; an accessor writes through. */
export function writeField<R, V>(r: R, field: keyof R | RecordField<R, V | undefined>, value: V | undefined): R {
  if (typeof field === 'object') return field.write(r, value);
  const next = { ...r } as Record<keyof R, unknown>;
  if (value === undefined) delete next[field];
  else next[field] = value;
  return next as R;
}

export type TaskKind = 'task' | 'milestone' | 'summary';

/**
 * Whether a task or milestone is left out of scheduling: it has no start, or it is a task with a start and neither an
 * end nor a duration. A summary is left out when every leaf under it is, or when it has no children and no start, as a
 * milestone with none is; the engine reads both from the tree.
 */
export function isUnscheduled(kind: TaskKind, start: number | undefined, end: number | undefined, duration: number | undefined): boolean {
  return kind !== 'summary' && (start === undefined || (kind === 'task' && end === undefined && duration === undefined));
}

/** A link into the task that holds it. Its link id is `${task}:${index}`. Default type FS. */
export interface Predecessor {
  readonly source: Id;
  readonly type?: LinkType;
  readonly lag?: number;
  /** What `lag` counts. Default `work`. */
  readonly lagUnit?: LagUnit;
}

/** A key holding a `Minute`. */
export type DateField<R> = FieldOf<R, number | undefined>;

/**
 * Which record fields hold what the engine reads. A date is a key holding a `Minute` or a `TimeField` read in the
 * scheduler's zone; a duration is a key holding work minutes or a work `DurationField`. The store's own id is
 * the task id. With `duration` mapped it is the length, except in a transaction that changed `end` and not
 * `duration` (a resize), where the length is the work time from start to end and is written back. With only `end`
 * mapped the length is always the work time from start to end. An edit that makes such a length negative is refused
 * with `end-before-start`.
 */
export type TaskFieldMap<R> = {
  readonly start: DateField<R> | TimeField<R>;
  /** Missing values mean `task`. This field and the next three are a key or a `RecordField`. */
  readonly kind?: FieldOf<R, TaskKind | undefined> | RecordField<R, TaskKind>;
  readonly parent?: FieldOf<R, Id | undefined> | RecordField<R, Id | undefined>;
  readonly constraint?: FieldOf<R, Constraint | undefined> | RecordField<R, Constraint>;
  /** A second dated constraint held together with `constraint` (`ScheduleTask.secondConstraint`). */
  readonly secondConstraint?: FieldOf<R, Constraint | undefined> | RecordField<R, Constraint>;
  /**
   * Which project the record belongs to (`ScheduleTask.projectKey`), as a key or read from the record: its status date
   * in `statusDates`, the project whose end an ALAP task goes to, and the one a Gantt measures its critical path and
   * slack in. A record with no value takes its parent's, so a key on each top-level summary is enough. Never written.
   */
  readonly projectKey?: FieldOf<R, string | number | undefined> | ((r: R) => string | number | undefined);
  /** Key in `AutoScheduleOptions.calendars`. */
  readonly calendar?: FieldOf<R, string | undefined> | RecordField<R, string>;
  /**
   * What the task's length counts in (`ScheduleTask.durationUnit`). A missing value, and any value on a milestone or a
   * summary, means `work`. A task reading `elapsed` schedules around the clock in place of its own, its resources' and
   * its inherited calendar, so its duration, segments and `remaining` are clock minutes and it may start and end at a
   * non-working moment. Never written.
   */
  readonly durationUnit?: FieldOf<R, TaskDurationUnit | undefined> | RecordField<R, TaskDurationUnit>;
  /**
   * The task's resources in `AutoScheduleOptions.resources`, as a key or an accessor. The task schedules on its
   * `calendar` and the calendars of its resources, intersected (`taskCalendars`). An edit that changes no task's
   * resolved calendar, such as one that only changes units, moves nothing.
   */
  readonly assignments?: FieldOf<R, readonly Assignment[] | undefined> | AssignmentField<R>;
  /**
   * Links into the task: a key, a `RecordField` reading and writing them where the record keeps them, or a function
   * that only reads. A predecessor that is not in the store is ignored. Everything that makes, edits or removes a
   * link writes through the accessor, so a record that holds its links nested or under a service's own name keeps
   * its other keys as they were; with a function, links are drawn and not edited.
   */
  readonly predecessors?: FieldOf<R, readonly Predecessor[] | undefined> | RecordField<R, readonly Predecessor[]> | ((r: R) => readonly Predecessor[] | undefined);
  /**
   * The task's segments, as a key holding `Segment`s or a `SegmentField`. A task with a segment left schedules from its
   * segments rather than its start, end and duration fields (`TaskTimes.segments`); a milestone or summary ignores them.
   * An edit of its start, end or duration field alone, its segments unchanged, `autoSchedule` makes a segment edit.
   */
  readonly segments?: FieldOf<R, readonly Segment[] | undefined> | SegmentField<R>;
  /**
   * Whether the task is scheduled by hand (`TaskTimes.manual`), as a key or read from the record. A dated manual task
   * keeps its start: no edit moves it but its own. The bounds it breaks are conflicts, and `onConflict: 'refuse'` does
   * not refuse them. Never written.
   */
  readonly manual?: FieldOf<R, boolean | undefined> | ((r: R) => boolean | undefined);
  /**
   * False makes the task inactive (`TaskTimes.active`), as a key or read from the record; a missing value is active. An
   * inactive summary makes every task under it inactive. An inactive task keeps its dates and is left out of the
   * schedule like an unscheduled one: links to and from it are ignored, no pass writes it, and an edit of its own dates
   * commits as written and moves no other task. Never written.
   */
  readonly active?: FieldOf<R, boolean | undefined> | ((r: R) => boolean | undefined);
  /**
   * When the task started and, with `actualEnd`, when it finished (`TaskTimes.actual`): a key holding a `Minute`, a
   * `TimeField`, or read from the record. A date alone is that day's first working minute, and for `actualEnd` its
   * last. Never written: the app writes what happened, in the same `store.transact`.
   */
  readonly actualStart?: DateField<R> | TimeField<R> | ((r: R) => Minute | undefined);
  /** When the task finished, read like `end`. */
  readonly actualEnd?: DateField<R> | TimeField<R> | ((r: R) => Minute | undefined);
  /**
   * The work minutes a started task has left. An edit that changes its end or its duration writes the difference here,
   * so a key or a `WorkDuration` is written; an accessor is only read, and then the app has to keep it in step itself.
   */
  readonly remaining?: FieldOf<R, number | undefined> | WorkDuration<R> | ((r: R) => number | undefined);
  /**
   * The work all the assignments of the task do: units times working minutes, over every assignment. A key or a
   * `WorkDuration`, written whenever the solver works a value out for the task, so it is kept rather than counted again
   * from the length and the assignments, which drifts by a minute. Without it the solver counts it each time.
   */
  readonly work?: FieldOf<R, number | undefined> | WorkDuration<R>;
  /**
   * Which of the length, the units and the work an edit of the task keeps, the solver working out one of the other two
   * (`FixedValue`). Only read. No value, the common case, leaves the task as it is written today: adding or removing a
   * resource changes nothing else. An app with no field of its own can read one off its data, and should return
   * `undefined` for a task whose length it does not want touched.
   */
  readonly fixed?: FieldOf<R, FixedValue | undefined> | ((r: R) => FixedValue | undefined);
} & (
  | { readonly duration: FieldOf<R, number | undefined> | WorkDuration<R>; readonly end?: DateField<R> | TimeField<R> }
  | { readonly duration?: undefined; readonly end: DateField<R> | TimeField<R> }
);

export interface AutoScheduleOptions<U = unknown> {
  readonly project: ProjectAnchor;
  readonly calendar: WorkCalendar;
  /** Copied when `autoSchedule` is called. A key starting with U+0000 throws `RangeError`. */
  readonly calendars?: ReadonlyMap<string, WorkCalendar>;
  /**
   * The resources `TaskFieldMap.assignments` refers to. Which calendar each has is read once, when `autoSchedule` is
   * called, and not at all without `assignments`, where a task's `calendar` key goes to the engine as is. A loaded task
   * whose resources leave it no working time in the week schedules on its own `calendar`.
   */
  readonly resources?: ResourceSource<U>;
  /**
   * A task with no calendar of its own and none from its resources schedules on the calendar of its nearest ancestor
   * summary that has one of its own; with none, on `calendar`. Default false. An edit of a summary's calendar, parent or
   * kind reschedules the tasks under it in the same transaction. The calendar field is never written.
   */
  readonly inheritCalendar?: boolean;
  readonly conflicts?: 'flexible' | 'strict';
  readonly gaps?: 'preserve' | 'compress';
  /** What is known up to here. Later edits place no task that has not started, and no work left, before it. */
  readonly statusDate?: Minute;
  /** The status date of each project (`TaskFieldMap.projectKey`). A project left out takes `statusDate`. */
  readonly statusDates?: ReadonlyMap<string | number, Minute>;
  /** Whether the work a started task has left still follows the links into it. Default `retain`. */
  readonly outOfSequence?: 'retain' | 'override';
  /** `refuse` (default): an edit that adds a conflict is refused. `accept`: it commits with the conflict. */
  readonly onConflict?: 'refuse' | 'accept';
  /**
   * The zone `TimeField`s are read and written in. Default: the runtime's zone. A project several people edit should
   * fix it to the project's zone so everyone schedules the same wall clock.
   */
  readonly zone?: string;
  /**
   * Called with the calendars now in force after `setCalendars`, and after an undo or a redo that put another set
   * back. Views that draw working time (`Gantt.setCalendars`) and the editor the user changed read it from here.
   */
  readonly onCalendarsChange?: (now: ScheduleCalendars) => void;
}

/** The calendars a schedule runs on: the default one, and the ones `TaskFieldMap.calendar` and resource keys name. */
export interface ScheduleCalendars {
  readonly calendar: WorkCalendar;
  readonly calendars?: ReadonlyMap<string, WorkCalendar>;
}

/**
 * What `setCalendars` rides on its transaction (`Transaction.meta`), and on the undo and redo of it. An app that
 * rolls a rejected save back passes `from` to `setCalendars(from, { origin: 'load' })` to put the calendars back too.
 */
export interface CalendarChange {
  readonly from: ScheduleCalendars;
  readonly to: ScheduleCalendars;
}

/** What `setCalendars` did: the records it moved and the bounds the new calendars broke, or why it changed nothing. */
export type CalendarResult =
  | { readonly ok: true; readonly moved: readonly Id[]; readonly conflicts: readonly Conflict<Id, string>[] }
  | { readonly ok: false; readonly refusal: Refusal };

/** Whether two sets hold the same calendars under the same keys, compared by contents, so a rebuilt equal set is no change. */
const sameCalendars = (a: ScheduleCalendars, b: ScheduleCalendars): boolean => {
  const same = (x: WorkCalendar, y: WorkCalendar | undefined) => x === y || (y !== undefined && JSON.stringify(x.spec) === JSON.stringify(y.spec));
  const [m, n] = [a.calendars, b.calendars];
  return same(a.calendar, b.calendar) && (m === n || ((m?.size ?? 0) === (n?.size ?? 0) && [...(m ?? [])].every(([key, c]) => same(c, n?.get(key)))));
};

export type Refusal =
  | { readonly kind: 'cycle'; readonly cycles: readonly Cycle<Id, string>[] }
  /** Conflicts the edit adds or makes worse; ones the store already had, no larger, do not count. */
  | { readonly kind: 'conflict'; readonly conflicts: readonly Conflict<Id, string>[] }
  /**
   * Edited tasks whose length comes from start and end (a resize, or no `duration` field) and whose end the edit put
   * before the start, tasks whose actual end the edit put before their actual start, and tasks with segments whose
   * end or duration edit leaves the last segment no work.
   */
  | { readonly kind: 'end-before-start'; readonly tasks: readonly Id[] }
  /** Edited tasks whose calendar and resource calendars, intersected, the edit left with no working time in the week. */
  | { readonly kind: 'no-working-time'; readonly tasks: readonly Id[] }
  /** Edited tasks whose start or end the edit put elsewhere than their actual start or end. */
  | { readonly kind: 'actual'; readonly tasks: readonly Id[] };

/** Thrown out of `store.transact` for a refused edit. The store is unchanged. `message` is one English sentence a view can show; `reason` holds the tasks. */
export class ScheduleRefusal extends Error {
  readonly code = 'refused';
  readonly refusal: Refusal;
  constructor(refusal: Refusal) {
    super(
      refusal.kind === 'cycle'
        ? 'Not saved: the tasks would depend on each other in a circle'
        : refusal.kind === 'conflict'
          ? 'Not saved: the dates would break a date constraint or a dependency'
          : refusal.kind === 'no-working-time'
            ? 'Not saved: the task would have no working time'
            : refusal.kind === 'actual'
              ? 'Not saved: the task has already started or finished'
              : 'Not saved: the end would come before the start',
    );
    this.name = 'ScheduleRefusal';
    this.refusal = refusal;
  }
}

/** Dates the edit would give each task it touches or moves, or why it would be refused. */
export type Preview =
  | {
      readonly ok: true;
      readonly tasks: ReadonlyMap<Id, { readonly start: Minute; readonly end: Minute }>;
      /**
       * Bounds the edit would break that hold in the schedule now, each with the cause it violates and the cause that
       * wins, as `ScheduleResult.conflicts` reads them. `autoSchedule` always answers with a list, empty when the edit
       * breaks nothing new; it is what `onConflict: 'accept'` would commit. A previewer of your own may leave it out.
       */
      readonly conflicts?: readonly Conflict<Id, string>[];
    }
  | { readonly ok: false; readonly refusal: Refusal };

export interface AutoScheduler<R> {
  /**
   * Puts `next` in place of the calendars the schedule runs on and moves every task the change moves, in one
   * transaction: one undo takes back the dates and the calendars together. Each task keeps the work it holds, counted
   * on the calendars in force when the call is made, so only its dates move; a task scheduled by its dates alone keeps
   * them just as one with a duration field does. A started task keeps what it has done and what it has left, and a
   * finished one keeps its actual dates. Bounds the new calendars break come back in `conflicts` rather than refusing
   * the change, whatever `onConflict` says: a holiday is a fact, and refusing it would leave the user unable to enter
   * one. A task that the new calendars leave with no working time refuses the whole change (`no-working-time`), and
   * then the store, the calendars and the undo history are as they were and no callback runs. A set that holds the
   * same calendars as the one in force changes nothing either: no undo step and no callback.
   *
   * `origin: 'load'` is for calendars that come from elsewhere, a push or a save that was rolled back: it puts them in
   * place, writes no date and takes no undo step, so the app sends the dates that came with them itself.
   */
  setCalendars(next: ScheduleCalendars, options?: { readonly origin?: 'user' | 'load' }): CalendarResult;
  /** Runs `write` against a scratch copy of the store and schedules it like a commit would, without writing. */
  preview(write: (draft: Pick<Draft<R>, 'get' | 'update'>) => void): Preview;
  /**
   * The calendar `record` schedules on, as the store stands: its own and its resources' calendars intersected, else
   * what it inherits, else `calendar`. A task whose length is clock time (`TaskFieldMap.durationUnit`) gets one that
   * works around the clock. Count its load on this one so every view agrees with the schedule.
   */
  calendarOf(record: R): WorkCalendar;
  /** The dates `level` would write, without writing. Refused on partial data and where leveling needs what is not set. */
  planLevel(request: LevelRequest<R>): LevelPlan;
  /**
   * Delays tasks to clear over-allocation of the requested resources (`LevelRequest`), in one transaction: one undo. It
   * writes the start of each task it delays (with only `end` mapped, the end too, keeping the length), and the schedule
   * moves the end and the successors in the same transaction. No constraint is written. Nothing to delay: no transaction.
   */
  level(request: LevelRequest<R>): LevelResult;
  /**
   * Changes the status date later edits are planned from: the one of project `projectKey` (`statusDates`), or without
   * it `statusDate`. Null clears it. Writes nothing and does not go into undo.
   */
  setStatusDate(at: Minute | null, projectKey?: string | number): void;
  dispose(): void;
}

/** Plain objects and arrays compare by their entries, anything else by identity. */
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!plain(a) || !plain(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
}
const plain = (v: unknown): v is Record<string, unknown> => {
  if (typeof v !== 'object' || v === null) return false;
  const proto = Object.getPrototypeOf(v);
  return Array.isArray(v) || proto === Object.prototype || proto === null;
};

const samePredecessors = (a: readonly Predecessor[] | undefined, b: readonly Predecessor[] | undefined) =>
  a === b || (a !== undefined && b !== undefined && a.length === b.length && a.every((p, i) => p.source === b[i]!.source && p.type === b[i]!.type && p.lag === b[i]!.lag && p.lagUnit === b[i]!.lagUnit));

type Plan<R> =
  | {
      readonly ok: true;
      /** The times the plan writes to each record it rewrites. Written, and so formatted, only on commit. */
      readonly patches: Map<Id, TaskDates>;
      readonly conflicts: Found;
      readonly engine: Engine<Id, string>;
      /** Built for this plan alone, rather than an edit of the committed schedule that must be rolled back or kept. */
      readonly fresh: boolean;
    }
  | { readonly ok: false; readonly refusal: Refusal };

/** The schedule of the committed store at `version`. */
interface Model {
  readonly engine: Engine<Id, string>;
  readonly version: number;
  readonly conflicts: Found;
}

/**
 * Each task's conflict and by how many real minutes it breaks the bound. A conflict is the task's place breaking its
 * earliest or latest start, whichever link, constraint or anchor sets that bound. Only a pinned task can break both, and
 * the only pinned tasks, manual ones, are left out, so a task has one conflict at most, always on the same side for one
 * direction and mode.
 */
type Found = ReadonlyMap<Id, { readonly conflict: Conflict<Id, string>; readonly amount: number }>;

/**
 * Reschedules the store after each user transaction that touches a mapped field, inside that transaction, so one undo
 * reverts the edit and everything it moved. An edit that creates a cycle, or (by default) a new or worse conflict, throws
 * `ScheduleRefusal` from `transact` and changes nothing. Loads, undo and redo are not rescheduled.
 *
 * An edit rewrites the records it edits and the records whose dates it moves; a record that does not match its schedule
 * but that the edit does not move stays as it is. It keeps the schedule of the committed store and places again only
 * what an edit can move. An edit that adds, removes or reorders records schedules everything.
 *
 * A record `isUnscheduled` judges so is left out: a task or milestone with no start, dated by its end alone or not at
 * all, or a task with a start but no end and no duration, a summary whose leaves are all left out, and a summary with no
 * children and no start, and so is an inactive record (`TaskFieldMap.active`), dates or not. Links to and from it are
 * ignored, and no pass writes it, so no pass makes a date it lacks. A dated record with no end, a milestone with only a
 * start or a task with a start and a duration, is scheduled, and a pass that moves it writes no end. A task with dates
 * and no duration is scheduled from its dates, and no pass writes it a duration.
 */
export function autoSchedule<R, U = unknown>(store: Store<R>, fields: TaskFieldMap<R>, options: AutoScheduleOptions<U>): AutoScheduler<R> {
  const watched = [fields.kind, fields.parent, fields.constraint, fields.secondConstraint, fields.durationUnit].filter((f) => f !== undefined);
  const read = readField as <V>(r: R, f: keyof R | RecordField<R, V | undefined> | undefined) => V | undefined;
  // Merged calendars join this Map as tasks ask for them; the engine reads it at each computation.
  const assigned = fields.assignments === undefined ? undefined : assignmentField(fields.assignments);
  const projectKeyOf = (r: R) => (typeof fields.projectKey === 'function' ? fields.projectKey(r) : read<string | number>(r, fields.projectKey));
  /** The calendars in force. `setCalendars`, and an undo or redo of one, put another set here. */
  let current: ScheduleCalendars = { calendar: options.calendar, ...(options.calendars && { calendars: options.calendars }) };
  let cals = taskCalendars(current.calendar, current.calendars, assigned && options.resources);
  /** Where inherited calendars are read: the draft or preview copy while an edit is planned, else the store. */
  let view: (id: Id) => R | undefined = store.get;
  const within = <T>(get: (id: Id) => R | undefined, run: () => T): T => {
    const outer = view;
    view = get;
    try {
      return run();
    } finally {
      view = outer;
    }
  };
  /** The own calendar of `r`'s nearest ancestor that has one. A parent chain that loops ends the search; the engine reports it. */
  const inherited = (r: R): string | undefined => {
    const seen = new Set<R>();
    for (let id = read<Id>(r, fields.parent); id !== undefined; ) {
      const a = view(id);
      if (a === undefined || seen.has(a)) return undefined;
      seen.add(a);
      const key = read<string>(a, fields.calendar);
      if (key !== undefined) return key;
      id = read<Id>(a, fields.parent);
    }
    return undefined;
  };
  /** Whether `r` is a task whose length is clock time, so it schedules around the clock and takes no calendar. */
  const clocked = (r: R) => read<TaskDurationUnit>(r, fields.durationUnit) === 'elapsed' && (read<TaskKind>(r, fields.kind) ?? 'task') === 'task';
  const NO_CALENDAR = { key: undefined, empty: false } as const;
  /**
   * The key of `r`'s calendar. Resources that leave it no working time in the week make it `empty`, and it falls back to
   * the task's own calendar. With neither, `inheritCalendar` gives it the inherited one. An unknown key goes to the
   * engine as is, which throws `ScheduleError` for it. A task whose length is clock time names none and is never empty:
   * no calendar can leave it without working time.
   */
  const keyOf = (r: R): { readonly key: string | undefined; readonly empty: boolean } => {
    if (clocked(r)) return NO_CALENDAR;
    const own = read<string>(r, fields.calendar);
    const key = assigned ? cals.key(own, assigned.read(r)) : own;
    const empty = key !== own && key !== undefined && cals.calendars.has(key) && !cals.hasWork(key);
    const found = empty ? own : key;
    return { key: found ?? (options.inheritCalendar ? inherited(r) : undefined), empty };
  };
  const calendarOf = (r: R) => {
    if (clocked(r)) return elapsedCalendar;
    const { key } = keyOf(r);
    return (key === undefined ? undefined : cals.calendars.get(key)) ?? current.calendar;
  };
  const recalendared = (c: Change<R>) => {
    const a = keyOf(c.before!);
    const b = keyOf(c.after!);
    return a.key !== b.key || a.empty !== b.empty;
  };
  const times = taskTimes(fields, options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone, calendarOf);
  let settings: ScheduleInput<Id, string> = {
    tasks: [],
    links: [],
    project: options.project,
    calendar: current.calendar,
    calendars: cals.calendars,
    ...(options.conflicts && { conflicts: options.conflicts }),
    ...(options.gaps && { gaps: options.gaps }),
    ...(options.statusDate !== undefined && { statusDate: options.statusDate }),
    ...(options.statusDates && { statusDates: new Map(options.statusDates) }),
    ...(options.outOfSequence && { outOfSequence: options.outOfSequence }),
    // Preview and commit read only dates and conflicts.
    criticalPath: false,
  };
  const structural = (c: Change<R>) => c.before === undefined || c.after === undefined || c.from !== undefined;
  const summary = (r: R) => read<TaskKind>(r, fields.kind) === 'summary';
  /** A summary's change that can change what the tasks under it inherit. Finding them reads the whole store, so it rebuilds. */
  const reinherits = (c: Change<R>) =>
    options.inheritCalendar === true &&
    (summary(c.before!) || summary(c.after!)) &&
    [fields.calendar, fields.parent, fields.kind].some((f) => f !== undefined && read<unknown>(c.before!, f) !== read<unknown>(c.after!, f));
  const reactivated = (c: Change<R>) => fields.active !== undefined && times.active(c.before!) !== times.active(c.after!);
  /** A summary's activity change, or its move in the tree, can change whether the tasks under it are active. */
  const reactivates = (c: Change<R>) =>
    fields.active !== undefined && (summary(c.before!) || summary(c.after!)) && (reactivated(c) || read<unknown>(c.before!, fields.parent) !== read<unknown>(c.after!, fields.parent));
  const rebuilds = (c: Change<R>) => structural(c) || reinherits(c) || reactivates(c);
  const reactual = (c: Change<R>) => {
    const a = times.actual(c.before!);
    const b = times.actual(c.after!);
    return a?.start !== b?.start || a?.end !== b?.end || a?.remaining !== b?.remaining;
  };
  const watches = (c: Change<R>) => rebuilds(c) || reactual(c) || reactivated(c) || times.changed(c.before!, c.after!) || times.manual(c.before!) !== times.manual(c.after!) || watched.some((f) => read<unknown>(c.before!, f) !== read<unknown>(c.after!, f)) || relinked(c) || recalendared(c);
  const rekeyed = (c: Change<R>) => projectKeyOf(c.before!) !== projectKeyOf(c.after!);
  /** Whether the project of a record places anything: it has a status date of its own, or a task goes to its far end. */
  const byProject = (get: (id: Id) => R | undefined = store.get) => {
    if (settings.statusDates !== undefined) return true;
    const type = 'start' in options.project ? 'ALAP' : 'ASAP';
    return fields.projectKey !== undefined && store.ids().some((id) => read<Constraint>(get(id) as R, fields.constraint)?.type === type);
  };
  // `resized` and `inverts` judge what an edit did to the fields, not to the times: segments that lose all their work
  // leave a task its fields, and the span they had is no edit of its end, nor a start and end it had in order.
  const resized = (c: Change<R> | undefined) => {
    if (!c?.before || !c.after || fields.end === undefined) return false;
    const a = stored(c.before);
    const b = stored(c.after);
    return a.end !== b.end && a.duration === b.duration;
  };
  /** The work time from start to end, for a task whose length comes from its dates: no duration, or a resize in `c`. */
  const derivedOf = (r: R, c: Change<R> | undefined): number | undefined => {
    const start = times.start(r);
    const end = times.end(r);
    if ((read<TaskKind>(r, fields.kind) ?? 'task') !== 'task') return undefined;
    // A finished task is as long as the work between its actual dates, and keeps its length where there is none.
    const act = times.actual(r);
    if (act?.end !== undefined && !times.segments(r)) return calendarOf(r).workBetween(act.start, act.end) || times.duration(r);
    if (start === undefined || end === undefined || times.segments(r)) return undefined;
    if (times.duration(r) !== undefined && !resized(c)) return undefined;
    return Math.max(0, calendarOf(r).workBetween(asMinute(start), asMinute(end)));
  };
  const inverts = (r: R | undefined) => {
    const s = r && stored(r);
    return s !== undefined && (s.end ?? Infinity) < (s.start ?? -Infinity);
  };
  /** An actual end before the actual start, which no schedule can show. */
  const actualInverts = (r: R | undefined) => {
    const a = r && times.actual(r);
    return a?.end !== undefined && a.end < a.start;
  };
  /** Whether no record of `ids` has `id` as its parent: a summary placed as long as its own dates. */
  const childless = (id: Id, ids: readonly Id[]) => !ids.some((x) => read<Id>(view(x)!, fields.parent) === id);

  /** What the start, end and duration fields hold, whatever segments the task has. */
  const stored = (r: R) => {
    const d = fields.duration;
    return {
      start: times.minute(fields.start, r),
      end: times.minute(fields.end, r, true),
      duration: d === undefined ? undefined : ((typeof d === 'object' ? d.read(r) : (r[d] as number | null | undefined)) ?? undefined),
    };
  };
  /**
   * `c`'s record with an edit of only the start, end or duration field of a task with segments made a segment edit:
   * a start moves the segments together to start there, an end sets the last segment's end, and, without a new end, a
   * duration sets the last segment's work to what the others leave. Clearing the start or the end clears the segments,
   * and the task follows the plain task rules. Null when the last segment would be left without work; undefined for
   * any other change.
   */
  function cellEdit(c: Change<R>): R | null | undefined {
    const span = c.before && c.after ? times.segments(c.after) : undefined;
    // The list as written, not as tidied: a calendar change that merges segments still moves them.
    if (!span || !times.segments(c.before!) || times.segmentsChanged(c.before!, c.after!)) return undefined;
    const a = stored(c.before!);
    const b = stored(c.after!);
    if (a.start === b.start && a.end === b.end && a.duration === b.duration) return undefined;
    const cleared = (x: number | undefined, y: number | undefined) => x !== undefined && y === undefined;
    if (cleared(a.start, b.start) || cleared(a.end, b.end)) return times.write(c.after!, { segments: { segments: [] } });
    const cal = calendarOf(c.after!);
    let list = b.start === a.start ? span.kept : shiftSegments(cal, span.kept, cal.workBetween(span.kept[0]!.start, b.start!));
    const last = list.at(-1)!;
    const rest = span.duration - cal.workBetween(last.start, last.end);
    const work = b.end !== a.end ? cal.workBetween(last.start, b.end!) : b.duration !== a.duration && b.duration !== undefined ? b.duration - rest : undefined;
    if (work !== undefined && work <= 0) return null;
    if (work !== undefined) list = [...list.slice(0, -1), { start: last.start, end: cal.add(last.start, work) }];
    return times.write(c.after!, { segments: { segments: list } });
  }
  /** A start or end edit that leaves the actual one: the schedule would put it back without a word. */
  const offActual = (c: Change<R>): boolean => {
    const act = c.before && c.after && times.actual(c.after);
    if (!act || summary(c.after!)) return false;
    const [a, b] = [stored(c.before!), stored(c.after!)];
    return (a.start !== b.start && b.start !== undefined && times.differs(c.after!, { start: act.start })) || (a.end !== b.end && b.end !== undefined && act.end !== undefined && times.differs(c.after!, { end: act.end }));
  };
  const leave = (r: R, work: number): R => {
    const f = fields.remaining!;
    const left = Math.max(0, work);
    return typeof f === 'object' ? f.write(r, left) : typeof f === 'function' ? r : { ...r, [f]: left };
  };
  /** An end or duration edit of a started task as an edit of the work it has left. */
  const leftEdit = (c: Change<R>): R | undefined => {
    const act = c.before && c.after && times.actual(c.after);
    if (!act || act.end !== undefined || act.remaining === undefined || times.actual(c.before!)?.remaining !== act.remaining) return undefined;
    const [was, now] = [times.segments(c.before!), times.segments(c.after!)];
    if (was || now) {
      const delta = was && now ? now.duration - was.duration : 0;
      return delta === 0 ? undefined : leave(c.after!, act.remaining + delta);
    }
    const [a, b] = [stored(c.before!), stored(c.after!)];
    const byEnd = a.end !== b.end && a.duration === b.duration;
    if (a.end === undefined || b.end === undefined || (!byEnd && (a.duration === b.duration || a.duration === undefined || b.duration === undefined))) return undefined;
    const delta = byEnd ? calendarOf(c.after!).workBetween(asMinute(a.end), asMinute(b.end)) : b.duration! - a.duration!;
    let r = byEnd && b.duration !== undefined ? times.write(c.after!, { duration: Math.max(0, b.duration + delta) }) : c.after!;
    // Cut to what is done or less, the task is finished where its new length ends, not where it ended before.
    if (!byEnd && act.remaining + delta <= 0) r = times.write(r, { end: calendarOf(r).add(act.start, b.duration!) });
    return leave(r, act.remaining + delta);
  };
  const workField = fields.work;
  const storedWork = (r: R): number | undefined =>
    (workField === undefined ? undefined : typeof workField === 'object' ? workField.read(r) : (r[workField] as number | null | undefined)) ?? undefined;
  const putWork = (r: R, w: number): R => (workField === undefined || storedWork(r) === w ? r : typeof workField === 'object' ? workField.write(r, w) : { ...r, [workField]: w });
  const fixedOf = (r: R): FixedValue | undefined => (fields.fixed === undefined ? undefined : typeof fields.fixed === 'function' ? fields.fixed(r) : (r[fields.fixed] as FixedValue | undefined));
  /** Work minutes as a field holds them: whole, and at least one where there is any work at all. */
  const whole = (w: number) => (w > 0 ? Math.max(1, Math.round(w)) : 0);
  /**
   * `c` with the value `TaskFieldMap.fixed` leaves the solver worked out again, and the work stored. The length comes
   * out as the first whole work minute by which the assignments have booked the work, the units as one ratio over
   * every assignment, and the work as what the assignments book over the length. Undefined where nothing came out.
   */
  function effortEdit(c: Change<R>): R | undefined {
    const r = c.after;
    if (fields.fixed === undefined || !assigned || r === undefined || c.from !== undefined) return undefined;
    const fixed = fixedOf(r);
    if (fixed === undefined || (read<TaskKind>(r, fields.kind) ?? 'task') !== 'task' || !times.active(r, view)) return undefined;
    // A finished task keeps what happened, an edit that cuts a started one to what it has done having finished it here.
    const act = times.actual(r);
    if (act?.end !== undefined) return undefined;
    const known = (list: readonly Assignment[]) => (options.resources ? list.filter((a) => options.resources!.records.get(a.resource) !== undefined) : list);
    const lengthOn = (x: R, cal: WorkCalendar, change: Change<R> | undefined): number | undefined => {
      const split = times.segments(x);
      if (split) return split.duration;
      const [start, end, duration] = [times.start(x), times.end(x), times.duration(x)];
      if (duration !== undefined && !resized(change)) return duration;
      return start === undefined || end === undefined ? undefined : Math.max(0, cal.workBetween(asMinute(start), asMinute(end)));
    };
    const partsOf = (x: R) => {
      const sp = times.segments(x);
      return sp && (sp.segments ?? [{ offset: 0, duration: sp.duration }]);
    };
    const cal = calendarOf(r);
    const b = c.before;
    const list = known(assigned.read(r));
    const length = lengthOn(r, cal, c);
    const held = storedWork(r);
    // What the edit changed, the length measured on the calendar the task had: a calendar change is no length edit.
    const edited = new Set<FixedValue>();
    if (b === undefined) {
      if (list.some((a) => (a.units ?? 1) > 0)) edited.add('units');
      if (length !== undefined) edited.add('duration');
      if (held !== undefined) edited.add('work');
    } else {
      const was = calendarOf(b);
      if (shapeKey(known(assigned.read(b))) !== shapeKey(list)) edited.add('units');
      if (times.segments(b) || times.segments(r) ? times.segmentsChanged(b, r) : lengthOn(b, was, undefined) !== lengthOn(r, was, c)) edited.add('duration');
      if (held !== undefined && held !== storedWork(b)) edited.add('work');
    }
    let target = solveFor(fixed, edited, b === undefined);
    if (target === undefined) return undefined;
    const ratesOf = (x: R, on: WorkCalendar) => known(assigned.read(x)).map((a) => rateOf(a, times.start(x), on));
    const rates = ratesOf(r, cal);
    // No one on the task, or nobody working: there is no length and no ratio to work out, so the edit stands as written.
    if (!rates.some((x) => x.pieces.some((p) => p.units > 0))) return undefined;
    const parts = partsOf(r);
    const booked = (x: R, on: WorkCalendar, change: Change<R> | undefined) => {
      const l = lengthOn(x, on, change);
      return l === undefined ? 0 : workOf(ratesOf(x, on), l, partsOf(x));
    };
    const was = b === undefined ? undefined : calendarOf(b);
    const bookedWas = b === undefined ? 0 : booked(b, was!, undefined);
    const work = held ?? whole(bookedWas);
    const workWas = (b === undefined ? undefined : storedWork(b)) ?? whole(bookedWas);
    // A started task keeps the work it has done where it did it, and only what is left is worked out again. What is
    // left is what the task booked from there to where it ended, as the record holds it, plus what this edit added to
    // the work: taking it off the whole work instead would count the work done at the rate of whoever is on it now.
    const done = act?.remaining === undefined || length === undefined ? undefined : Math.max(0, length - act.remaining);
    const doneAt = done === undefined ? undefined : positionOf(done, length!, parts);
    const left =
      doneAt === undefined ? work
      : b === undefined ? work - workBelow(rates, doneAt, parts)
      : bookedWas - workBelow(ratesOf(b, was!), doneAt, partsOf(b)) + (work - workWas);
    if (target !== 'work' && held === undefined && work === 0) target = 'work';
    if (target === 'work') return length === undefined ? undefined : putWork(r, whole(booked(r, cal, c)));
    if (target === 'units') {
      // The ratio is over what is left: on a started task the rest of the length has to hold it, not the whole length.
      const now = length === undefined ? 0 : workOf(doneAt === undefined ? rates : ratesFrom(rates, doneAt), length, parts);
      if (!(now > 0) || !(left > 0)) return undefined;
      const ids = new Set(list);
      return putWork(
        assigned.write(
          r,
          assigned.read(r).map((a) => (ids.has(a) ? scaled(a, left / now) : a)),
        ),
        work,
      );
    }
    const at = doneAt === undefined ? finishOf(rates, work, parts) : left <= 0 ? doneAt : finishOf(ratesFrom(rates, doneAt), left, parts);
    if (at === undefined || !Number.isSafeInteger(at) || (parts && at === 0)) return undefined;
    const reach = doneAt === undefined ? at : Math.max(at, doneAt);
    const start = times.start(r);
    const split = times.segments(r);
    let out: R;
    let grew: number;
    if (split && parts) {
      const n = parts.filter((g) => g.offset < reach).length;
      const g = parts[n - 1]!;
      const segments = [...split.kept.slice(0, n - 1), { start: split.kept[n - 1]!.start, end: cal.add(split.kept[n - 1]!.start, reach - g.offset) }];
      grew = segments.reduce((sum, s) => sum + cal.workBetween(s.start, s.end), 0);
      out = times.write(r, { segments: { segments }, end: segments.at(-1)!.end, duration: grew });
    } else if (times.duration(r) !== undefined || (times.end(r) === undefined && fields.duration !== undefined)) {
      out = times.write(r, { duration: (grew = reach) });
    } else if (start !== undefined) {
      out = times.write(r, { end: cal.add(start, (grew = reach)) });
    } else return undefined;
    if (done !== undefined) {
      const stillLeft = Math.max(0, grew - done);
      // Nothing left to do: the task ends where what it has done ends, as an edit that cuts it that short does.
      if (stillLeft === 0 && !split && act) out = times.write(out, { end: cal.add(act.start, grew) });
      out = leave(out, stillLeft);
    }
    return putWork(out, work);
  }
  /** `given` with each cell edit `cellEdit` makes, or the refusal of the edits it refuses. */
  function translated(given: readonly Change<R>[]): readonly Change<R>[] | Refusal {
    const off = given.filter(offActual).map((c) => c.id);
    if (off.length > 0) return { kind: 'actual', tasks: store.ids().filter((id) => off.includes(id)) };
    const refused: Id[] = [];
    const out = given.map((c) => {
      const after = cellEdit(c);
      if (after === null) refused.push(c.id);
      const edited = after && after !== c.after ? { ...c, after } : c;
      const left = leftEdit(edited);
      const next = left ? { ...edited, after: left } : edited;
      const solved = after === null ? undefined : effortEdit(next);
      return solved && solved !== next.after ? { ...next, after: solved } : next;
    });
    return refused.length > 0 ? { kind: 'end-before-start', tasks: store.ids().filter((id) => refused.includes(id)) } : out;
  }

  /** Links into record `r`, from the predecessors that are `present`. */
  function linksOf(id: Id, r: R, present: (id: Id) => boolean): ScheduleLink<Id, string>[] {
    const links: ScheduleLink<Id, string>[] = [];
    times.predecessors(r)?.forEach((p, i) => {
      if (present(p.source)) links.push({ id: `${String(id)}:${i}`, source: p.source, target: id, type: p.type ?? 'FS', ...(p.lag !== undefined && { lag: p.lag }), ...(p.lagUnit !== undefined && { lagUnit: p.lagUnit }) });
    });
    return links;
  }
  const relinked = (c: Change<R>) => fields.predecessors !== undefined && !samePredecessors(times.predecessors(c.before!), times.predecessors(c.after!));

  /**
   * The engine's task for record `r`, whether it inverts, and whether it newly has no working time. `c` is its change in
   * the transaction being planned, and `ids` the records it plans. A task whose length comes from its dates and a
   * summary with no child among `ids` invert when `c` puts the end before the start.
   */
  function describe(id: Id, r: R, c: Change<R> | undefined, ids: readonly Id[] = store.ids()) {
    const start = times.start(r);
    const end = times.end(r);
    const kind = read<TaskKind>(r, fields.kind) ?? 'task';
    const parent = read<Id>(r, fields.parent);
    const constraint = read<Constraint>(r, fields.constraint);
    const secondConstraint = read<Constraint>(r, fields.secondConstraint);
    const projectKey = projectKeyOf(r);
    const { key: calendar, empty } = keyOf(r);
    const actual = times.actual(r);
    const unscheduled = !times.active(r, view) || isUnscheduled(kind, start ?? actual?.start, end ?? actual?.end, times.duration(r));
    const base = {
      id,
      ...(parent !== undefined && { parent }),
      ...(projectKey !== undefined && { projectKey }),
      ...(constraint !== undefined && { constraint }),
      ...(secondConstraint !== undefined && { secondConstraint }),
      ...(calendar !== undefined && { calendar }),
      ...(start !== undefined && { start }),
      ...(end !== undefined && { end }),
      ...(unscheduled && { unscheduled }),
      ...(actual && { actual }),
      ...(start !== undefined && times.manual(r) && { fixedStart: start }),
    };
    const derived = derivedOf(r, c);
    const split = kind === 'task' ? times.segments(r)?.segments : undefined;
    const duration = times.duration(r);
    const unit = clocked(r) ? ({ durationUnit: 'elapsed' } as const) : {};
    const task: ScheduleTask<Id> =
      kind === 'milestone'
        ? { ...base, kind }
        : kind === 'summary'
          ? { ...base, kind, ...(duration !== undefined && { duration }) }
          : split
            ? { ...base, kind, ...unit, segments: split }
            : { ...base, kind, ...unit, duration: derived ?? duration ?? 0 };
    const inverted = c?.after !== undefined && ((inverts(r) && !inverts(c.before) && (derived !== undefined || (kind === 'summary' && childless(id, ids)))) || (actualInverts(r) && !actualInverts(c.before)));
    // A record loaded with no working time keeps its fallback; only an edit that makes it so is refused.
    const unworkable = !unscheduled && empty && c?.after !== undefined && !(c.before !== undefined && keyOf(c.before).empty);
    return { task, inverted, unworkable };
  }

  function build(get: (id: Id) => R | undefined, ids: readonly Id[], changes: ReadonlyMap<Id, Change<R>>): Engine<Id, string> | Refusal {
    const present = new Set(ids);
    const tasks: ScheduleTask<Id>[] = [];
    const links: ScheduleLink<Id, string>[] = [];
    const inverted: Id[] = [];
    const unworkable: Id[] = [];
    for (const id of ids) {
      const d = describe(id, get(id)!, changes.get(id), ids);
      tasks.push(d.task);
      links.push(...linksOf(id, get(id)!, (x) => present.has(x)));
      if (d.inverted) inverted.push(id);
      if (d.unworkable) unworkable.push(id);
    }
    if (unworkable.length > 0) return { kind: 'no-working-time', tasks: unworkable };
    return inverted.length > 0 ? { kind: 'end-before-start', tasks: inverted } : new Engine({ ...settings, tasks, links }, true);
  }

  /**
   * The scheduled dates of `r`, and the derived length where there is one. A dated record with no end gets none, and a
   * record with no duration gets none: its length stays in its dates. A task with segments gets its placed segments
   * (`placed`, or its dates for one segment) and all three times, which `TaskTimes.write` writes only to fields that
   * hold a value. A summary gets the work between its dates as its duration, where its duration holds another value.
   * Only a summary with a scheduled child comes here with no start: any other record with none is not in the engine.
   * `read` is the span the task was scheduled as, which `setCalendars` holds from before the calendars changed.
   */
  const patchOf = (r: R, dates: { start: Minute; end: Minute }, derived: number | undefined, placed: readonly Segment[] | undefined, read = times.segments(r)): TaskDates => {
    if (read) {
      // A finished task keeps only the work inside its actual dates; any other task keeps the work its segments hold.
      const kept = placed ?? [dates];
      const work = times.actual(r)?.end === undefined ? read.duration : kept.reduce((sum, x) => sum + calendarOf(r).workBetween(x.start, x.end), 0);
      return { ...dates, duration: work, segments: { segments: kept } };
    }
    const actual = times.actual(r);
    if (placed && fields.segments !== undefined) return { ...dates, segments: { segments: placed } };
    const noEnd = !actual && times.start(r) !== undefined && times.end(r) === undefined;
    const at: TaskDates = { start: dates.start, ...(!noEnd && { end: dates.end }), ...(derived !== undefined && times.duration(r) !== undefined && { duration: derived }) };
    if (!summary(r) || times.duration(r) === undefined) return at;
    const work = calendarOf(r).workBetween(dates.start, dates.end);
    return work === times.duration(r) ? at : { ...at, duration: work };
  };

  function conflictsOf(engine: Engine<Id, string>): Found {
    const out = new Map<Id, { conflict: Conflict<Id, string>; amount: number }>();
    if (engine.cycles) return out;
    engine.forEachConflict((task, violated, by, amount) => {
      const cause = engine.cause(by);
      if (cause.kind !== 'fixed' && cause.kind !== 'actual') out.set(task, { conflict: { task, violated: engine.cause(violated), by: cause }, amount });
    });
    return out;
  }

  /** `ids` and the tasks at `indexes`, once each, in task order. */
  function ordered(engine: Engine<Id, string>, ids: Iterable<Id>, indexes: Iterable<number>): Id[] {
    const marks = new Uint8Array(engine.size);
    for (const id of ids) {
      const i = engine.indexOf(id);
      if (i !== undefined) marks[i] = 1;
    }
    for (const i of indexes) marks[i] = 1;
    const out: Id[] = [];
    for (let i = 0; i < marks.length; i++) if (marks[i]) out.push(engine.idOf(i));
    return out;
  }

  let model: Model | undefined;
  /** Why the committed store has no schedule, at the version it failed for. */
  let broken: { readonly version: number; readonly error: unknown } | undefined;
  /** The plan of the transaction being committed, kept until its listener call. */
  let pending: (Plan<R> & { ok: true }) | undefined;
  const discard = (p: Plan<R> & { ok: true }) => {
    if (!p.fresh) p.engine.rollback();
  };

  function sync(): Model | undefined {
    if (pending) {
      discard(pending);
      pending = undefined;
    }
    if (model?.version === store.version) return model;
    model = undefined;
    if (broken?.version === store.version) return undefined;
    try {
      const engine = within(store.get, () => build(store.get, store.ids(), new Map())) as Engine<Id, string>;
      model = { engine, version: store.version, conflicts: conflictsOf(engine) };
    } catch (error) {
      broken = { version: store.version, error };
    }
    return model;
  }

  /**
   * Brings `engine` to the committed store by applying the committed `changes`. `planned`: the engine holds the plan of
   * this transaction, so it already has its links, and a record whose patch undid the edit still needs its committed fields.
   */
  function advance(engine: Engine<Id, string>, changes: readonly Change<R>[], planned: boolean): void {
    const tasks: ScheduleTask<Id>[] = [];
    const links = new Map<Id, ScheduleLink<Id, string>[]>();
    try {
      for (const c of changes) {
        if (!planned && !watches(c) && !rekeyed(c)) continue;
        tasks.push(describe(c.id, c.after!, undefined).task);
        if (!planned && relinked(c)) links.set(c.id, linksOf(c.id, c.after!, store.has));
      }
      if (tasks.length > 0 || links.size > 0) engine.update(tasks, links);
    } catch {
      engine.rollback();
      model = undefined;
      return;
    }
    engine.commit();
    model = { engine, version: store.version, conflicts: conflictsOf(engine) };
  }

  function plan(get: (id: Id) => R | undefined, changes: readonly Change<R>[]): Plan<R> {
    const m = sync();
    const byId = new Map(changes.map((c) => [c.id, c]));
    if (!m || changes.some(rebuilds)) {
      const removed = new Set(changes.filter((c) => c.after === undefined).map((c) => c.id));
      const ids = [...store.ids().filter((id) => !removed.has(id)), ...changes.filter((c) => c.before === undefined).map((c) => c.id)];
      const engine = build(get, ids, byId);
      if (!(engine instanceof Engine)) return { ok: false, refusal: engine };
      // Without a committed schedule to compare with, every record is a candidate.
      const old = m && !m.engine.cycles && !engine.cycles ? m.engine : undefined;
      const moved = (id: Id) => {
        const i = old!.indexOf(id);
        const j = engine.indexOf(id);
        if (j === undefined) return false;
        if (i === undefined) return true;
        const a = old!.dates(i);
        const b = engine.dates(j);
        return a.start !== b.start || a.end !== b.end;
      };
      return finish(get, engine, true, old ? ids.filter((id) => byId.has(id) || moved(id)) : ids, byId);
    }
    const tasks: ScheduleTask<Id>[] = [];
    const links = new Map<Id, ScheduleLink<Id, string>[]>();
    const inverted: Id[] = [];
    const unworkable: Id[] = [];
    for (const c of changes) {
      const d = describe(c.id, c.after!, c);
      tasks.push(d.task);
      if (relinked(c)) links.set(c.id, linksOf(c.id, c.after!, store.has));
      if (d.inverted) inverted.push(c.id);
      if (d.unworkable) unworkable.push(c.id);
    }
    // In store order: a record that was unscheduled before this edit is not in the engine.
    const inStore = (ids: readonly Id[]) => store.ids().filter((id) => ids.includes(id));
    if (unworkable.length > 0) return { ok: false, refusal: { kind: 'no-working-time', tasks: inStore(unworkable) } };
    if (inverted.length > 0) return { ok: false, refusal: { kind: 'end-before-start', tasks: inStore(inverted) } };
    m.engine.begin();
    try {
      m.engine.update(tasks, links);
    } catch (error) {
      m.engine.rollback();
      throw error;
    }
    const touched = m.engine.touched();
    // No `touched` means the committed store had a cycle and so no schedule to compare with.
    const candidates = touched ? ordered(m.engine, byId.keys(), touched) : store.ids();
    return finish(get, m.engine, false, candidates, byId);
  }

  function finish(get: (id: Id) => R | undefined, engine: Engine<Id, string>, fresh: boolean, candidates: readonly Id[], byId: ReadonlyMap<Id, Change<R>>): Plan<R> {
    const cycles = engine.cycles;
    if (cycles) {
      if (!fresh) engine.rollback();
      return { ok: false, refusal: { kind: 'cycle', cycles } };
    }
    const patches = new Map<Id, TaskDates>();
    for (const id of candidates) {
      const i = engine.indexOf(id);
      if (i === undefined) continue;
      const r = get(id)!;
      // Every edited task is a candidate, so a segment edit inside the same span, which `touched` leaves out, is written.
      const at = patchOf(r, engine.dates(i), derivedOf(r, byId.get(id)), engine.segments(i));
      if (times.differs(r, at)) patches.set(id, at);
    }
    return { ok: true, patches, conflicts: conflictsOf(engine), engine, fresh };
  }

  function check(get: (id: Id) => R | undefined, changes: readonly Change<R>[]): Plan<R> | undefined {
    if (!changes.some(watches) && !(changes.some(rekeyed) && byProject(get))) return undefined;
    const p = plan(get, changes);
    if (!p.ok || options.onConflict === 'accept') return p;
    if (!model) {
      discard(p);
      throw broken!.error;
    }
    const before = model.conflicts;
    const added = [...p.conflicts].filter(([task, f]) => f.amount > (before.get(task)?.amount ?? 0)).map(([, f]) => f.conflict);
    if (added.length === 0) return p;
    discard(p);
    return { ok: false, refusal: { kind: 'conflict', conflicts: added } };
  }

  /** The `meta` of every calendar change this scheduler wrote, so an undo of one is known from any other transaction. */
  const swaps = new WeakSet<object>();
  /** Set until the commit of `setCalendars` reaches the edit pass, which must not count its planned dates again. A subscriber's own edit in the same call is counted. */
  let swapping = false;
  /** Puts `next` in force and drops the schedule, which was counted on the calendars before it. */
  const use = (next: ScheduleCalendars) => {
    current = next;
    cals = taskCalendars(next.calendar, next.calendars, assigned && options.resources);
    settings = { ...settings, calendar: next.calendar, calendars: cals.calendars };
    if (pending) discard(pending);
    pending = model = broken = undefined;
  };

  const stopHook = store.beforeCommit((draft, changes, origin) =>
    within(draft.get, () => {
      if (swapping) {
        swapping = false;
        return;
      }
      if (pending) {
        discard(pending);
        pending = undefined;
      }
      if (origin !== 'user') return;
      const cells = translated(changes);
      if ('kind' in cells) throw new ScheduleRefusal(cells);
      cells.forEach((c, i) => c !== changes[i] && draft.update(c.id, () => c.after!));
      const p = check(draft.get, cells);
      if (!p) return;
      if (!p.ok) throw new ScheduleRefusal(p.refusal);
      const before = new Map(changes.map((c) => [c.id, c.before]));
      // An edited record the schedule puts back where it was keeps its stored object, so the store writes nothing for it,
      // and the plan takes its stored fields, as the commit leaves no change for it.
      const kept: ScheduleTask<Id>[] = [];
      for (const [id, at] of p.patches) {
        const was = before.get(id);
        const next = times.write(draft.get(id)!, at);
        if (was !== undefined && !times.differs(was, at) && same(next, was)) {
          draft.update(id, () => was);
          kept.push(describe(id, was, undefined).task);
        } else draft.update(id, () => next);
      }
      if (kept.length > 0 && !p.fresh) p.engine.update(kept, new Map());
      pending = p;
    }),
  );
  const stopListen = store.subscribe((tx) => {
    if (typeof tx.meta === 'object' && tx.meta !== null && swaps.has(tx.meta)) {
      // The commit of a calendar change already has them in force; its undo or redo puts the other set back.
      if (tx.origin !== 'user') {
        use((tx.meta as CalendarChange)[tx.origin === 'undo' ? 'from' : 'to']);
        options.onCalendarsChange?.(current);
      }
      return;
    }
    const p = pending;
    pending = undefined;
    if (p && (tx.origin !== 'user' || model?.version === store.version)) discard(p);
    else if (p) {
      // A plan that compiled everything placed added records at the end, wherever they landed: build again from the store.
      if (p.fresh) model = undefined;
      else advance(p.engine, tx.changes, true);
      return;
    }
    if (model?.version === store.version) return;
    if (!model || model.version !== store.version - 1 || tx.changes.some(rebuilds)) {
      model = undefined;
      return;
    }
    model.engine.begin();
    advance(model.engine, tx.changes, false);
  });

  /** `r` delayed to `start`, keeping its length. */
  const moveTo = (r: R, start: Minute): R => {
    if (fields.duration !== undefined) return times.write(r, { start });
    const cal = calendarOf(r);
    return times.write(r, { start, end: cal.add(start, cal.workBetween(times.start(r)!, times.end(r)!)) });
  };
  /**
   * Leveling's moves on `engine`, a schedule of the store of its own. `place` keeps a move untried. `move` tries one on
   * top of the moves kept so far, placing only what it changes, and answers what `preview` of them all would.
   */
  function trials(engine: Engine<Id, string>): { move: LevelSource<R>['move']; place: LevelSource<R>['place'] } {
    type Dates = { start: Minute; end: Minute };
    const model = sync()!;
    const kept = new Map<Id, Change<R>>();
    /** `Preview.tasks` of the kept moves, and its entries changed since a trial was last kept. */
    const tasks = new Map<Id, Dates>();
    const unreported = new Map<Id, Dates | undefined>();
    /** Moves `place` kept that the engine does not have yet. */
    let queued: { readonly id: Id; readonly task: ScheduleTask<Id>; readonly watched: boolean }[] = [];
    /** Some move in the engine is a change `check` watches; until then `Preview.tasks` is empty. */
    let watching = false;
    let refused = false;
    let open = false;
    const get = (id: Id) => kept.get(id)?.after ?? store.get(id);

    /** `id` moved to `start`: its change, undefined for none, or null where the edit is refused. */
    const changeOf = (id: Id, start: Minute) => {
      const before = store.get(id)!;
      const after = moveTo(before, start);
      if (after === before) return undefined;
      const cells = translated([{ id, before, after }]);
      return 'kind' in cells ? null : cells[0]!;
    };
    /** `ids`, every kept move when the engine starts to hold a watched one, and what the engine moved since `begin`. */
    const reached = (ids: Id[], watched: boolean) => {
      const out = new Set(ids);
      if (watched && !watching) for (const id of kept.keys()) out.add(id);
      const touched = engine.touched();
      if (touched) for (const i of touched) out.add(engine.idOf(i));
      else for (let i = 0; i < engine.size; i++) out.add(engine.idOf(i));
      return out;
    };
    /** The entry in `Preview.tasks` of each of `ids`, as `finish` and `preview` make it for the moves in the engine. */
    const entries = (ids: Iterable<Id>) => {
      const out = new Map<Id, Dates | undefined>();
      for (const t of ids) {
        const i = engine.indexOf(t);
        if (i === undefined) continue;
        const change = kept.get(t);
        const r = change?.after ?? store.get(t)!;
        const dates = engine.dates(i);
        const j = model.engine.indexOf(t);
        const was = j === undefined ? undefined : model.engine.dates(j);
        const candidate = change !== undefined || was?.start !== dates.start || was.end !== dates.end;
        const entry = change !== undefined || (candidate && times.differs(r, patchOf(r, dates, derivedOf(r, change), engine.segments(i))));
        out.set(t, entry ? dates : undefined);
      }
      return out;
    };
    const record = (changed: ReadonlyMap<Id, Dates | undefined>) => {
      for (const [t, dates] of changed) {
        unreported.set(t, dates);
        if (dates) tasks.set(t, dates);
        else tasks.delete(t);
      }
    };
    const report = () => {
      const out = new Map(unreported);
      unreported.clear();
      return out;
    };
    const flush = () => {
      if (queued.length === 0) return;
      const watched = queued.some((q) => q.watched);
      engine.begin();
      engine.update(queued.map((q) => q.task));
      const ids = reached(queued.map((q) => q.id), watched);
      engine.commit();
      queued = [];
      if (watched || watching) record(entries(ids));
      watching ||= watched;
    };

    return {
      place: (id, start) =>
        within(get, () => {
          if (refused) return;
          const c = changeOf(id, start);
          if (c === undefined) return;
          const d = c && describe(id, c.after!, c);
          if (!c || !d || d.unworkable || d.inverted) return void (refused = true);
          kept.set(id, c);
          queued.push({ id, task: d.task, watched: watches(c) });
        }),
      move(id, start) {
        if (open) engine.rollback();
        open = false;
        return within(get, (): LevelTrial => {
          flush();
          if (refused) return { ok: false };
          const c = changeOf(id, start);
          if (c === undefined) return { ok: true, got: tasks.get(id), keep: report };
          if (c === null) return { ok: false };
          const watched = watches(c);
          if (!watching && !watched) return { ok: true, got: undefined, keep: () => (kept.set(id, c), report()) };
          const d = describe(id, c.after!, c);
          if (d.unworkable || d.inverted) return { ok: false };
          engine.begin();
          open = true;
          engine.update([d.task]);
          kept.set(id, c);
          const changed = entries(reached([id], true));
          kept.delete(id);
          // Limit: the settle pass and this conflict scan still visit every task, O(tasks) per trial; a dirty list in
          // Engine.settle and conflicts kept per touched task if projects outgrow the 10,000-task bench.
          if (options.onConflict !== 'accept') {
            const amounts = new Map<Id, number>();
            engine.forEachConflict((task, _violated, by, amount) => engine.cause(by).kind !== 'fixed' && engine.cause(by).kind !== 'actual' && amounts.set(task, amount));
            for (const [task, amount] of amounts) if (amount > (model.conflicts.get(task)?.amount ?? 0)) return { ok: false };
          }
          return {
            ok: true,
            got: changed.get(id),
            keep() {
              engine.commit();
              open = false;
              kept.set(id, c);
              watching = true;
              record(changed);
              return report();
            },
          };
        });
      },
    };
  }
  const leveling = (request: LevelRequest<R>) => {
    const refuse = (refusal: LevelRefusal) => ({ ok: false, refusal }) as const;
    if (request.connection?.complete === false) return refuse({ kind: 'partial-data' });
    const resources = options.resources;
    if (!assigned || !resources) return refuse({ kind: 'unsupported', need: 'resources' });
    if (!('start' in options.project)) return refuse({ kind: 'unsupported', need: 'forward' });
    if (options.gaps === 'compress') return refuse({ kind: 'unsupported', need: 'gaps-preserve' });
    const pool = new Map<Id, { calendar: WorkCalendar; capacity: Capacity }>();
    for (const id of resources.records.ids()) {
      const u = resources.records.get(id)!;
      const key = resources.calendar?.(u);
      pool.set(id, { calendar: (key === undefined ? undefined : cals.calendars.get(key)) ?? current.calendar, capacity: resources.capacity?.(u) ?? 1 });
    }
    /** The schedule `slack` builds, which the moves then go on. */
    let engine: Engine<Id, string> | undefined;
    let moves: ReturnType<typeof trials> | undefined;
    const session = () => (moves ??= trials(engine!));
    const source: LevelSource<R> = {
      ids: store.ids(),
      get: (id) => store.get(id)!,
      kind: (r) => read<TaskKind>(r, fields.kind) ?? 'task',
      parent: (r) => read<Id>(r, fields.parent),
      dates(r) {
        const start = times.start(r);
        const end = times.end(r);
        const duration = times.duration(r);
        if (start === undefined || !times.active(r, store.get) || isUnscheduled(read<TaskKind>(r, fields.kind) ?? 'task', start, end, duration)) return undefined;
        return { start, end: end ?? (duration ? calendarOf(r).add(start, duration) : start) };
      },
      segments: (r) => times.segments(r)?.kept,
      started: (r) => times.actual(r) !== undefined,
      constraints: (r) => [read<Constraint>(r, fields.constraint), read<Constraint>(r, fields.secondConstraint)],
      predecessors: (r) => times.predecessors(r),
      assignments: (r) => assigned.read(r),
      calendarOf,
      slack() {
        const built = within(store.get, () => build(store.get, store.ids(), new Map()));
        if (!(built instanceof Engine)) return built;
        engine = built;
        const result = built.result(true, !byProject());
        if (!result.ok) return { kind: 'cycle', cycles: result.cycles };
        return new Map([...result.tasks].map(([id, t]) => [id, t.totalSlack]));
      },
      resources: pool,
      move: (id, start) => session().move(id, start),
      place: (id, start) => session().place(id, start),
      preview: (starts) => api.preview((d) => starts.forEach((start, id) => d.update(id, (r) => moveTo(r, start)))),
    };
    return planLeveling(source, request);
  };

  const api: AutoScheduler<R> = {
    setCalendars(next, how) {
      const from = current;
      const announce = (): CalendarResult => {
        options.onCalendarsChange?.(current);
        return { ok: true, moved: [], conflicts: [] };
      };
      if (how?.origin === 'load') {
        use(next);
        return announce();
      }
      if (sameCalendars(from, next)) return { ok: true, moved: [], conflicts: [] };
      const old = sync();
      const ids = store.ids();
      if (!old || old.engine.cycles) {
        // Nothing for the dates to follow: the calendars change and no date does.
        const meta: CalendarChange = { from, to: next };
        use(next);
        swaps.add(meta);
        store.transact(() => {}, { meta });
        return announce();
      }
      // Every task as the calendars in force describe it: the work it holds, and a split task's segments and gaps.
      const held = within(store.get, () => ids.map((id) => ({ task: describe(id, store.get(id)!, undefined).task, span: times.segments(store.get(id)!) })));
      const was = new Map(
        ids.map((id) => {
          const i = old.engine.indexOf(id);
          return [id, i === undefined ? undefined : old.engine.dates(i)] as const;
        }),
      );
      const before = old.conflicts;
      use(next);
      let planned;
      try {
        planned = within(store.get, () => {
          const present = new Set(ids);
          const tasks: ScheduleTask<Id>[] = [];
          const links: ScheduleLink<Id, string>[] = [];
          const unworkable: Id[] = [];
          /** What each task is scheduled as: the span held from before, or the one the new calendars give it back. */
          const spans: (SegmentSpan | undefined)[] = [];
          ids.forEach((id, k) => {
            const r = store.get(id)!;
            // A segment list with no work left reads as a plain task. Where the new calendars give it work back there
            // is no held length to keep, so the record is read again and the task is split as it stands.
            const back = held[k]!.span === undefined ? times.segments(r) : undefined;
            const { key } = keyOf(r);
            const { calendar: _, ...rest } = back === undefined ? held[k]!.task : describe(id, r, undefined).task;
            spans.push(back ?? held[k]!.span);
            if (rest.unscheduled !== true && !cals.hasWork(key)) unworkable.push(id);
            tasks.push({ ...rest, ...(key !== undefined && { calendar: key }) } as ScheduleTask<Id>);
            links.push(...linksOf(id, r, (x) => present.has(x)));
          });
          if (unworkable.length > 0) return { refusal: { kind: 'no-working-time', tasks: unworkable } as const };
          const engine = new Engine({ ...settings, tasks, links }, true);
          const patches = new Map<Id, TaskDates>();
          ids.forEach((id, k) => {
            const i = engine.indexOf(id);
            if (i === undefined) return;
            const span = spans[k];
            const dates = engine.dates(i);
            const stood = was.get(id);
            if (!span && stood?.start === dates.start && stood.end === dates.end) return;
            const r = store.get(id)!;
            const placed = engine.segments(i);
            // The length is held from before, so no task is written one it did not have: only its dates move.
            const at: TaskDates = span ? { ...dates, duration: span.duration, segments: { segments: placed ?? [dates] } } : patchOf(r, dates, undefined, placed, undefined);
            if (times.differs(r, at)) patches.set(id, at);
          });
          return { patches, found: conflictsOf(engine) };
        });
      } catch (error) {
        use(from);
        throw error;
      }
      if (planned.refusal) {
        use(from);
        return { ok: false, refusal: planned.refusal };
      }
      const meta: CalendarChange = { from, to: next };
      swaps.add(meta);
      // A commit with no date to write never reaches the edit pass, so there is nothing to skip.
      swapping = planned.patches.size > 0;
      let moved: readonly Id[];
      try {
        const tx = store.transact((d) => planned.patches.forEach((at, id) => d.update(id, (r) => times.write(r, at))), { meta });
        moved = tx?.changes.map((c) => c.id) ?? [];
      } catch (error) {
        use(from);
        throw error;
      } finally {
        swapping = false;
      }
      options.onCalendarsChange?.(current);
      return { ok: true, moved, conflicts: [...planned.found].filter(([id, f]) => f.amount > (before.get(id)?.amount ?? 0)).map(([, f]) => f.conflict) };
    },
    planLevel(request) {
      const p = leveling(request);
      return p.ok ? { ok: true, tasks: p.tasks, unresolved: p.unresolved } : p;
    },
    level(request) {
      const p = leveling(request);
      if (!p.ok) return p;
      if (p.starts.size === 0) return { ok: true, moved: [], unresolved: p.unresolved };
      try {
        const tx = store.transact((d) => p.starts.forEach((start, id) => d.update(id, (r) => moveTo(r, start))));
        return { ok: true, moved: tx?.changes.map((c) => c.id) ?? [], unresolved: p.unresolved };
      } catch (error) {
        if (error instanceof ScheduleRefusal) return { ok: false, refusal: { kind: 'schedule', refusal: error.refusal } };
        throw error;
      }
    },
    preview(write) {
      const overlay = new Map<Id, R>();
      const get = (id: Id) => overlay.get(id) ?? store.get(id);
      write({
        get,
        update(id, patch) {
          const old = get(id);
          if (old === undefined) throw new Error(`unknown id ${String(id)}`);
          overlay.set(id, typeof patch === 'function' ? patch(old) : { ...old, ...patch });
        },
      });
      return within(get, () => {
        const edits = [...overlay].filter(([id, after]) => after !== store.get(id)).map(([id, after]): Change<R> => ({ id, before: store.get(id)!, after }));
        const changes = translated(edits);
        if ('kind' in changes) return { ok: false, refusal: changes };
        for (const c of changes) overlay.set(c.id, c.after!);
        const p = check(get, changes);
        if (!p) return { ok: true, tasks: new Map(), conflicts: [] };
        if (!p.ok) return { ok: false, refusal: p.refusal };
        const touched = new Set([...changes.map((c) => c.id), ...p.patches.keys()]);
        const tasks = new Map([...touched].flatMap((id) => {
          const i = p.engine.indexOf(id);
          return i === undefined ? [] : [[id, p.engine.dates(i)] as const];
        }));
        // What the edit breaks on top of what the committed store already breaks, as `check` weighs it to refuse.
        const before = model?.conflicts;
        const conflicts = [...p.conflicts].filter(([task, f]) => f.amount > (before?.get(task)?.amount ?? 0)).map(([, f]) => f.conflict);
        discard(p);
        return { ok: true, tasks, conflicts };
      });
    },
    calendarOf,
    setStatusDate(at, projectKey) {
      if (pending) discard(pending);
      pending = model = broken = undefined;
      if (projectKey !== undefined) {
        const dates = new Map(settings.statusDates);
        if (at === null) dates.delete(projectKey);
        else dates.set(projectKey, at);
        settings = { ...settings, statusDates: dates };
        return;
      }
      const { statusDate: _, ...rest } = settings;
      settings = at === null ? rest : { ...rest, statusDate: at };
    },
    dispose() {
      if (pending) discard(pending);
      pending = undefined;
      stopHook();
      stopListen();
    },
  };
  return api;
}
