import type { FieldOf, Id, RowSource } from '@flowact/data';
import { mergeCalendars, type WorkCalendar } from './calendar.ts';
import type { Minute } from './time.ts';

/** A stretch of an assignment with units of its own. */
export interface AssignmentPhase {
  /** Work minutes on the task calendar, from the end of the phase before it; the first from the assignment start. */
  readonly duration: number;
  readonly units: number;
}

export interface AssignmentBase {
  readonly resource: Id;
  /** The share of the resource's working time the task takes. 1 is full time. Default 1. */
  readonly units?: number;
  /** Phases from the assignment start, each with its own units. After the last one, `units`. Cut at the assignment end. */
  readonly phases?: readonly AssignmentPhase[];
}

/** From the task start plus `delay` to the task end. Without `delay`, the whole task. */
export interface TaskAssignment extends AssignmentBase {
  /** Work minutes on the task calendar. Default 0. */
  readonly delay?: number;
  readonly duration?: never;
  readonly start?: never;
  readonly end?: never;
}

/** From the task start plus `delay`, for `duration`, wherever the task ends. */
export interface LengthAssignment extends AssignmentBase {
  /** Work minutes on the task calendar. Default 0. */
  readonly delay?: number;
  /** Work minutes on the task calendar. */
  readonly duration: number;
  readonly start?: never;
  readonly end?: never;
}

/** Fixed dates. Moving the task leaves them. */
export interface DatesAssignment extends AssignmentBase {
  readonly start: Minute;
  readonly end: Minute;
  readonly delay?: never;
  readonly duration?: never;
}

/** One resource on a task and the part of the task it works. The fields it has pick the shape. */
export type Assignment = TaskAssignment | LengthAssignment | DatesAssignment;

/** Reads and writes a task record's assignments. An empty list is unassigned. `write` returns a copy and leaves `record` as is. */
export interface AssignmentField<R> {
  read(record: R): readonly Assignment[];
  write(record: R, assignments: readonly Assignment[]): R;
  /** How many assignments a record can hold. None means no limit. */
  readonly max?: number;
}

/** Units a resource has from `start` to `end`. A side left out is open: always before, or from then on. */
export interface CapacityInterval {
  readonly start?: Minute;
  readonly end?: Minute;
  readonly units: number;
}

/**
 * The units a resource can give at once: one number, or intervals that each have their own. Outside every interval it
 * has none, and where two overlap the first in the list holds.
 */
export type Capacity = number | readonly CapacityInterval[];

/** The resources. A resource's id is its id in `records`. */
export interface ResourceSource<U> {
  readonly records: RowSource<U>;
  /** A key in `calendars`. None means the resource does not limit when its tasks are scheduled. */
  calendar?(resource: U): string | undefined;
  /** Units the resource can give at once, which can change over time. Default 1. */
  capacity?(resource: U): Capacity | undefined;
}

/**
 * `field` as an accessor. A key reads a missing value as no assignments; writing none where the key is missing returns
 * `record` as is, like `keyField` writing `null`.
 */
export function assignmentField<R>(field: FieldOf<R, readonly Assignment[] | undefined> | AssignmentField<R>): AssignmentField<R> {
  if (typeof field === 'object') return field;
  return {
    read: (record) => (record[field] as readonly Assignment[] | undefined) ?? [],
    write: (record, assignments) => (assignments.length === 0 && record[field] === undefined ? record : { ...record, [field]: assignments }),
  };
}

/** Task calendars resolved from a task's own calendar and its resources' calendars. */
export interface TaskCalendars {
  /** The given calendars and every merged calendar made so far, for `ScheduleInput.calendars`. Merged keys start with U+0000. */
  readonly calendars: ReadonlyMap<string, WorkCalendar>;
  /**
   * The key of the calendar a task schedules on: the task's `calendar` and the calendar of each assigned resource that
   * has one, intersected. None of them is `undefined`, the default calendar. A key not in `calendars` comes back as is.
   * A task or resource calendar starting with U+0000 throws `RangeError`, as it could name a merged calendar.
   */
  key(calendar: string | undefined, assignments: readonly Assignment[]): string | undefined;
  /**
   * Whether the calendar at `key` has working time in its week. Without it a calendar has at most the working time of
   * its exceptions, so the engine cannot place a task past them.
   */
  hasWork(key: string | undefined): boolean;
}

/**
 * Resolves task calendars against `calendar` (the default) and `calendars`, which it copies. Which calendar each
 * resource has is read here, once. An assignment to a resource not in `resources` is ignored. Each set of two or more
 * keys gets one merged calendar, made the first time a task asks for it.
 */
export function taskCalendars<U>(calendar: WorkCalendar, calendars?: ReadonlyMap<string, WorkCalendar>, resources?: ResourceSource<U>): TaskCalendars {
  const reserved = (k: string) => {
    if (k.startsWith('\0')) throw new RangeError(`calendar key ${JSON.stringify(k)}: keys starting with U+0000 are kept for merged calendars`);
    return k;
  };
  const own = new Map(calendars);
  for (const k of own.keys()) reserved(k);
  const byResource = new Map<Id, string>();
  if (resources?.calendar) {
    for (const id of resources.records.ids()) {
      const r = resources.records.get(id);
      const k = r === undefined ? undefined : resources.calendar(r);
      if (k !== undefined) byResource.set(id, reserved(k));
    }
  }
  return {
    calendars: own,
    key(task, assignments) {
      if (task !== undefined) reserved(task);
      let keys: Set<string> | undefined;
      for (const a of assignments) {
        const k = byResource.get(a.resource);
        if (k !== undefined && k !== task) (keys ??= new Set()).add(k);
      }
      if (!keys) return task;
      if (task !== undefined) keys.add(task);
      const sorted = [...keys].sort();
      if (sorted.length === 1) return sorted[0];
      const unknown = sorted.find((k) => !own.has(k));
      if (unknown !== undefined) return unknown;
      const merged = `\0${JSON.stringify(sorted)}`;
      if (!own.has(merged)) own.set(merged, mergeCalendars(sorted.map((k) => own.get(k)!)));
      return merged;
    },
    hasWork: (key) => ((key === undefined ? undefined : own.get(key)) ?? calendar).week.some((hours) => hours.length > 0),
  };
}
