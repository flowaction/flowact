import type { Id, Scalar, Store } from '@flowact/data';
import type { ColumnDef } from '@flowact/grid';
import { readField, type Minute, type ScheduleCalendars, type WorkCalendar } from '@flowact/scheduling';
import { DEFAULT_MESSAGES, type GanttMessages } from './messages.ts';
import type { WorkDay } from './predecessors.ts';
import { formatWorkDuration, taskReader, type GanttFields, type TaskReader } from './tasks.ts';

/**
 * One saved plan of a task: the dates it held when that plan was saved. `key` names the plan among the task's
 * `fields.baselines`, and a `GanttBaseline` with the same `key` draws it.
 */
export interface TaskBaseline {
  readonly key: Id;
  readonly start: Minute;
  /** Exclusive, as a task's `end` is. */
  readonly end: Minute;
}

/** A baseline the Gantt draws under every bar (`GanttOptions.baselines`, `Gantt.setBaselines`). */
export interface GanttBaseline {
  /** An entry of `fields.baselines`. Left out, the `baselineStart` and `baselineEnd` pair. */
  readonly key?: Id;
  /** Said in a bar's accessible name, after the first baseline. */
  readonly name?: string;
  /** CSS colour of its bars. Default `--fs-gantt-baseline`. */
  readonly color?: string;
}

/** One baseline of one task, as a bar's accessible name says it. */
export interface BaselineInfo {
  readonly key?: Id;
  readonly start: Minute;
  readonly end: Minute;
  readonly name?: string;
}

/** The dates a task holds for one baseline, or none. */
export type BaselineDates = { readonly start: Minute; readonly end: Minute } | undefined;

/** How much fainter a baseline under the active one is drawn, on screen and in a scene. */
export const BASELINE_DIM = 0.6;

/** Height in px of each baseline bar when a row draws `count` of them: one keeps today's 4 px, then 3, then 2. */
export const baselineHeight = (count: number): number => (count <= 1 ? 4 : count === 2 ? 3 : 2);

/**
 * How many baselines a row `rowHeight` px tall draws: each needs its 2 px and a 1 px gap, over a bar of at least 4 px
 * centred in the row, so a 32 px row holds four and a 40 px row six. At least one, however short the row.
 */
export const baselineLimit = (rowHeight: number): number => Math.max(1, Math.floor((rowHeight - 4) / 6));

/**
 * Bar height of a row `rowHeight` px tall that draws `count` baselines under it: half the row as today, shrunk where
 * the baselines and the 1 px gaps below it would not fit, and never under 4 px. With none it is the row's 0.625 as before.
 */
export function baselineBarHeight(rowHeight: number, count: number): number {
  const want = Math.round(rowHeight * (count ? 0.5 : 0.625));
  if (!count) return Math.max(4, want);
  const band = count * baselineHeight(count) + count - 1;
  return Math.max(4, Math.min(want, rowHeight - 2 * (band + 1)));
}

/** Top of baseline `i`, from the row top: under the bar, each a 1 px gap below the one before it. */
export const baselineTop = (barTop: number, barHeight: number, height: number, i: number): number => barTop + barHeight + 1 + i * (height + 1);

/**
 * Reads a task's saved plans. A `GanttBaseline` without a `key` is the `baselineStart` and `baselineEnd` pair; one with
 * a key is the first entry of `fields.baselines` that has it and holds two whole minutes that do not run backwards.
 * Entries that do not, and keys no entry has, give no dates and so no bar.
 */
export function baselineReader<R>(reader: TaskReader<R>, zone: string): (record: R, baseline: GanttBaseline) => BaselineDates {
  const { fields, times } = reader;
  const field = fields.baselines;
  const list = field === undefined ? undefined : typeof field === 'function' ? (r: R) => field(r, zone) : (r: R) => readField<R, readonly TaskBaseline[]>(r, field);
  const pair = fields.baselineStart !== undefined && fields.baselineEnd !== undefined;
  const dated = (e: TaskBaseline): boolean => Number.isSafeInteger(e.start) && Number.isSafeInteger(e.end) && e.end >= e.start;
  return (r, b) => {
    if (b.key === undefined) {
      // The pair is read as it always was, dates that run backwards included, so a Gantt without the option is unchanged.
      if (!pair) return undefined;
      const start = times.minute(fields.baselineStart, r);
      const end = times.minute(fields.baselineEnd, r, true);
      return start === undefined || end === undefined ? undefined : { start, end };
    }
    const found = list?.(r)?.find((e) => e != null && e.key === b.key && dated(e));
    return found && { start: found.start, end: found.end };
  };
}

/** Which difference `baselineColumn` shows. */
export type BaselineSide = 'start' | 'end' | 'duration';

/**
 * A grid column whose values are work minutes, so they are read on the calendars in force. `Gantt.setCalendars` calls
 * `setCalendars` on every column of `GanttOptions.columns` that has one, so such a column never counts on the old
 * calendars. The Gantt's `baselineColumn` is one.
 */
export type CalendarColumn<R> = ColumnDef<R> & { setCalendars(next: ScheduleCalendars): void };

export interface BaselineColumnOptions {
  /** Which difference the column shows. */
  readonly side: BaselineSide;
  /** Calendar of tasks without a calendar key, as `GanttOptions.calendar`. */
  readonly calendar: WorkCalendar;
  readonly calendars?: ReadonlyMap<string, WorkCalendar>;
  /** The zone the date fields are read in, as `GanttOptions.zone`. Default: the runtime's zone. */
  readonly zone?: string;
  /** Reads a task with no calendar of its own on its nearest ancestor's, as `GanttOptions.inheritCalendar`. Default false. */
  readonly inheritCalendar?: boolean;
  /** Which baseline to compare with. Default: the `baselineStart` and `baselineEnd` pair. The Gantt's own list is not read. */
  readonly baseline?: GanttBaseline;
  /** The work day its `d` and `w` count with. Default 8 hours, 5 days. */
  readonly workDay?: WorkDay;
  /** Default `messages.baselineColumn`. */
  readonly header?: string;
  /** The Gantt's `messages`: the header and the letters of lengths (`units`). */
  readonly messages?: Partial<GanttMessages>;
}

/**
 * A read-only grid column of how far a task runs from one of its baselines, in work minutes on the task's calendar:
 * `'start'` and `'end'` how much later each date is, `'duration'` how much longer the task is. Later or longer is
 * positive, earlier or shorter negative, and a task that moved over non-working time alone is 0. A task without that
 * baseline, or without the date the side compares, has an empty cell. Sorting, filtering and aggregates go by the
 * minutes, and the cell text is a work length such as `2d` or `-4h`. Its id is `baseline-start`, with the baseline's
 * key after it when it has one (`baseline-start-1`), so columns of several baselines sit in one grid. It follows
 * `Gantt.setCalendars` (`CalendarColumn`), so the Gantt it is given to never counts its minutes on the old calendars.
 */
export function baselineColumn<R>(store: Store<R>, fields: GanttFields<R>, options: BaselineColumnOptions): CalendarColumn<R> {
  const { side } = options;
  const zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const reader = taskReader(fields, options.calendar, options.calendars, zone, undefined, options.inheritCalendar ? store.get : undefined);
  const read = baselineReader(reader, zone);
  const baseline = options.baseline ?? {};
  const day = options.workDay ?? { hoursPerDay: 8, daysPerWeek: 5 };
  const msg = { ...DEFAULT_MESSAGES, ...options.messages };
  /** Work minutes from `a` to `b` on `cal`, negative when `b` is the earlier. */
  const between = (cal: WorkCalendar, a: Minute, b: Minute): number => (b >= a ? cal.workBetween(a, b) : -cal.workBetween(b, a));
  const value = (r: R): number | null => {
    const base = read(r, baseline);
    if (base === undefined) return null;
    const cal = reader.calendarOf(r);
    const start = reader.times.start(r);
    const end = reader.times.end(r);
    if (side === 'start') return start === undefined ? null : between(cal, base.start, start);
    if (side === 'end') return end === undefined ? null : between(cal, base.end, end);
    if (start === undefined || end === undefined) return null;
    return cal.workBetween(start, end) - cal.workBetween(base.start, base.end);
  };
  return {
    setCalendars: (next) => reader.setCalendars(next),
    id: `baseline-${side}${baseline.key === undefined ? '' : `-${String(baseline.key)}`}`,
    header: options.header ?? msg.baselineColumn(side, baseline.name),
    width: 100,
    align: 'end',
    type: 'number',
    aggregate: 'sum',
    value,
    format: (v: Scalar) => (typeof v === 'number' ? formatWorkDuration(v, day.hoursPerDay * 60, msg.units) : ''),
  };
}
