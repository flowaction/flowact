import type { WallRange, WallTime } from '@flowact/recurrence';
import { calendarCell, startOfWeek } from './layout.ts';

const DAY = 86_400_000;

/**
 * `resource-day` and `resource-week` are the resource timeline over a day by hours and over a week by days. `units` is a
 * day's time grid with a column per resource. `period` is the days a `SchedulerPeriod` gives. `grid` lists a calendar month's
 * events as rows of an editable grid. `week-agenda` is the week as seven day boxes listing the events of each day.
 * `day-timeline` is the week as day rows on one day's time axis.
 */
export type SchedulerView = 'day' | 'week' | 'week-agenda' | 'day-timeline' | 'month' | 'year' | 'agenda' | 'grid' | 'resource-day' | 'resource-week' | 'units' | 'period';

/**
 * Whether `view` draws the time an event holds around itself, so it is also given the events the window holds through
 * a buffer alone. The day-cell and list views place an event by its own times and must not take one that is not in the
 * window at all.
 */
export const drawsBuffers = (view: SchedulerView): boolean => view !== 'month' && view !== 'week-agenda' && view !== 'year' && view !== 'agenda' && view !== 'grid';

/**
 * The half-open range `[from, to)` of whole days that holds `date`, as 4 days or 2 weeks from a week start. `weekStart`
 * is the component's, 0 Sunday to 6 Saturday.
 */
export type SchedulerPeriod = (date: WallTime, weekStart: number) => WallRange;

export interface RangeOptions {
  /** First day of a week, 0 Sunday to 6 Saturday. Default 1, Monday. */
  readonly weekStart?: number;
  /** Days the agenda lists from the date. Default 12. */
  readonly agendaDays?: number;
  /** Required by the `period` view. */
  readonly period?: SchedulerPeriod;
  /** `Intl` calendar id of the month, grid and year views' months and years, such as `persian`. Default Gregorian. */
  readonly calendarSystem?: string;
}

function periodOf(date: WallTime, options: RangeOptions): WallRange {
  if (!options.period) throw new TypeError("the 'period' view needs a period function");
  const r = options.period(date, options.weekStart ?? 1);
  if (!(r.from <= date && date < r.to) || r.from % DAY !== 0 || r.to % DAY !== 0) throw new RangeError('a period must be whole days holding its date');
  return r;
}

const midnight = (t: WallTime): WallTime => (Math.floor(t / DAY) * DAY) as WallTime;

/** Steps stay in the years 1 to 9999, where every Gregorian day and week view's range is defined. */
const FIRST = new Date(0).setUTCFullYear(1, 0, 1);
const END = new Date(0).setUTCFullYear(10000, 0, 1);

/**
 * The wall-time window a view shows for `date`: its day (also for the units view), its week (also for the week agenda, day timeline and resource views), the whole weeks of its month grid
 * (the same weeks `monthGrid` lays out), its calendar month (grid), its calendar year (months and years in `calendarSystem`), `agendaDays` days from it, or `period`'s range.
 */
export function viewRange(view: SchedulerView, date: WallTime, options: RangeOptions = {}): WallRange {
  const span = (from: number, days: number): WallRange => ({ from: from as WallTime, to: (from + days * DAY) as WallTime });
  switch (view) {
    case 'day':
    case 'resource-day':
    case 'units':
      return span(midnight(date), 1);
    case 'week':
    case 'week-agenda':
    case 'day-timeline':
    case 'resource-week':
      return span(startOfWeek(date, options.weekStart), 7);
    case 'agenda':
      return span(midnight(date), options.agendaDays ?? 12);
    case 'month': {
      const m = calendarCell('month', date, options.calendarSystem);
      const from = startOfWeek(m.from, options.weekStart);
      const last = startOfWeek((m.to - DAY) as WallTime, options.weekStart);
      return span(from, (last - from) / DAY + 7);
    }
    case 'grid':
      return calendarCell('month', date, options.calendarSystem);
    case 'year':
      return calendarCell('year', date, options.calendarSystem);
    case 'period':
      return periodOf(date, options);
  }
}

/**
 * `date` moved one view length: a day, a week, a calendar month or year (the same month of the year and day of the month,
 * clamped to the month's length; months and years in `calendarSystem`), or the agenda's days. A period goes to the next
 * one's start, its `to`, or to the previous one's: the period holding the day before, when that one ends at this start,
 * else the same length back. A step that would leave the years 1 to 9999, or whose calendar month or year would leave the
 * contract range [0000-12-25, 10000-01-08) of `calendarCell`, returns `date`.
 */
export function stepDate(view: SchedulerView, date: WallTime, dir: 1 | -1, options: RangeOptions = {}): WallTime {
  const t = step(view, date, dir, options);
  return t < FIRST || t >= END ? date : t;
}

function step(view: SchedulerView, date: WallTime, dir: 1 | -1, options: RangeOptions): WallTime {
  switch (view) {
    case 'day':
    case 'resource-day':
    case 'units':
      return (date + dir * DAY) as WallTime;
    case 'week':
    case 'week-agenda':
    case 'day-timeline':
    case 'resource-week':
      return (date + dir * 7 * DAY) as WallTime;
    case 'agenda':
      return (date + dir * (options.agendaDays ?? 12) * DAY) as WallTime;
    case 'month':
    case 'grid':
    case 'year': {
      const cal = options.calendarSystem;
      const month = calendarCell('month', date, cal);
      const cell = view === 'year' ? calendarCell('year', date, cal) : month;
      try {
        let to = dir === 1 ? cell.to : calendarCell(view === 'year' ? 'year' : 'month', (cell.from - DAY) as WallTime, cal).from;
        if (view === 'year') {
          const end = calendarCell('year', to, cal).to;
          for (let m = cell.from; m < month.from; m = calendarCell('month', m, cal).to) {
            const next = calendarCell('month', to, cal).to;
            if (next >= end) break;
            to = next;
          }
        }
        const length = calendarCell('month', to, cal).to - to;
        return (to + Math.min(midnight(date) - month.from, length - DAY) + (date - midnight(date))) as WallTime;
      } catch (e) {
        // The date's own cells passed above, so a RangeError here is calendarCell's: the next cell leaves the contract range.
        if (e instanceof RangeError) return date;
        throw e;
      }
    }
    case 'period': {
      const r = periodOf(date, options);
      if (dir === 1) return r.to;
      const before = periodOf((r.from - DAY) as WallTime, options);
      return before.to === r.from ? before.from : ((2 * r.from - r.to) as WallTime);
    }
  }
}
