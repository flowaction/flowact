/**
 * The work of one task's assignments, as typed by a person: how much each books, how typed hours go into them, and what
 * is written beside them so the schedule keeps the hours. `workGrid` and the assignment section of the task dialog
 * share it, so a cell and a field mean the same.
 */
import { assignmentField, loadItems, setPeriodWork, writeField, type Assignment, type FixedValue, type Minute, type Segment, type TaskDates, type WorkCalendar } from '@flowact/scheduling';
import type { GanttFields, TaskReader } from './tasks.ts';

export interface WorkSpan {
  readonly start: Minute;
  readonly end: Minute;
  readonly segments?: readonly Segment[];
}
type Period = Pick<WorkSpan, 'start' | 'end'>;

/** The work minutes `a` books on a task over `span`, in `period` alone where one is given. */
export const bookedWork = (span: WorkSpan, a: Assignment, cal: WorkCalendar, period: Period = { start: -Infinity as Minute, end: Infinity as Minute }): number =>
  loadItems(span, a, cal).reduce((sum, it) => {
    const from = it.start > period.start ? it.start : period.start;
    const to = it.end < period.end ? it.end : period.end;
    return from < to ? sum + it.units * cal.workBetween(from, to) : sum;
  }, 0);

/** `a` without its own units: one full-time unit wherever it works. */
const whole = ({ phases: _phases, ...a }: Assignment): Assignment => ({ ...a, units: 1 }) as Assignment;
/** The minutes `a` could book in `period` at one unit: 0 where the task does not work there. */
export const bookable = (span: WorkSpan, a: Assignment, cal: WorkCalendar, period?: Period): number => bookedWork(span, whole(a), cal, period);

/** `a` with every units value multiplied by `k`, those of its phases too. */
export const scaleUnits = (a: Assignment, k: number): Assignment =>
  ({ ...a, units: (a.units ?? 1) * k, ...(a.phases && { phases: a.phases.map((p) => ({ ...p, units: p.units * k })) }) }) as Assignment;

/** `a` booking `work` minutes in all over the time it has: in the proportion it has now, evenly where it books none. */
export function spreadWork(span: WorkSpan, a: Assignment, cal: WorkCalendar, work: number): Assignment {
  const now = bookedWork(span, a, cal);
  if (now > 0 && work > 0) return Math.abs(now - work) < 1e-6 ? a : scaleUnits(a, work / now);
  const room = bookable(span, a, cal);
  return room > 0 ? ({ ...whole(a), units: work / room } as Assignment) : a;
}

/** Whether `a` runs to the end of its task wherever that is, so a longer task gives it time. */
const open = (a: Assignment): boolean => a.start === undefined && a.duration === undefined;

/** The assignments of one task and the time they work in, while an edit changes them. */
export interface TaskWork {
  readonly span: WorkSpan;
  readonly list: readonly Assignment[];
}

/**
 * `w` with the work that its assignments at `at` book in `period` set to `work` minutes together: shared in the
 * proportion they have there now, or by their units where they have none. With `grow`, a period the task ends before
 * makes the task longer up to the period's last working minute; nobody gets work in the time between.
 */
export function typeWork(w: TaskWork, at: readonly number[], cal: WorkCalendar, period: Period, work: number, grow: boolean): TaskWork {
  let { span } = w;
  const list = [...w.list];
  let free = at.filter((i) => bookable(span, list[i]!, cal, period) > 0);
  if (free.length === 0) {
    const end = cal.previous(period.end);
    free = at.filter((i) => open(list[i]!));
    if (!grow || !(work > 0) || free.length === 0 || period.start < span.end || cal.workBetween(period.start, end) <= 0) return w;
    const added = { start: span.end, end };
    span = { start: span.start, end };
    list.forEach((a, i) => open(a) && (list[i] = setPeriodWork(span, a, cal, added, 0)));
    free = free.filter((i) => bookable(span, list[i]!, cal, period) > 0);
  }
  const had = free.map((i) => bookedWork(span, list[i]!, cal, period));
  const weights = had.some((n) => n > 0) ? had : free.map((i) => list[i]!.units || 1);
  const sum = weights.reduce((a, b) => a + b, 0);
  free.forEach((i, k) => (list[i] = setPeriodWork(span, list[i]!, cal, period, (work * weights[k]!) / sum)));
  return { span, list };
}

/** What the record says an edit keeps (`TaskFieldMap.fixed`). */
export const fixedOf = <R>(fields: GanttFields<R>, r: R): FixedValue | undefined =>
  fields.fixed === undefined ? undefined : typeof fields.fixed === 'function' ? fields.fixed(r) : (r[fields.fixed] as FixedValue | undefined);

/**
 * `r` with `w` written: the assignments, a later end, and the work field where the schedule would not keep it in step.
 * Work and units written together are what makes `autoSchedule` keep both on a task whose `fixed` is `units` or `work`
 * and work out the length, so `typed` says the hours are what the person typed. With `fixed` `duration` the schedule
 * counts the work itself, and without `fixed` nothing else does.
 */
export function writeWork<R>(reader: TaskReader<R>, r: R, was: WorkSpan | undefined, w: TaskWork | { readonly span: undefined; readonly list: readonly Assignment[] }, typed: boolean): R {
  const { fields, times } = reader;
  const field = assignmentField(fields.assignments!);
  let next = field.write(r, w.list);
  // The calendar of the assignments written: a person with hours of their own narrows it.
  const cal = reader.calendarOf(next);
  if (w.span && was && w.span.end !== was.end) {
    const at: TaskDates = { ...(times.duration(r) !== undefined && { duration: cal.workBetween(w.span.start, w.span.end) }), ...(times.end(r) !== undefined && { end: w.span.end }) };
    next = times.write(next, at);
  }
  const fixed = fixedOf(fields, r);
  if (fields.work === undefined || !w.span || fixed === 'duration' || (fixed !== undefined && !typed)) return next;
  const sum = w.list.reduce((n, a) => n + bookedWork(w.span!, a, cal), 0);
  // A sum of fractional units is kept as it is: rounded, it would move the end by a minute.
  return writeField<R, number>(next, fields.work as never, Math.abs(sum - Math.round(sum)) < 1e-6 ? Math.round(sum) : sum);
}
