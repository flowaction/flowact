import type { WallRange, WallTime } from '@flowact/recurrence';
import type { UnitStep } from '@flowact/timeline';
import { calendarCell, checkedWeeks, startOfWeek } from './layout.ts';

const DAY = 86_400_000;

/**
 * `resource-day`, `resource-week`, `resource-two-weeks` and `resource-month` are the resource timeline over a day by hours
 * and over a week, two weeks and a calendar month by days; `resource-period` is it over the range and the cells of a
 * `SchedulerResourcePeriod`. `units` is a
 * day's time grid with a column per resource, and `units-period` the time grid of several days with a column for each
 * resource on each of them (`SchedulerUnitsPeriod`). `period` is the days a `SchedulerPeriod` gives. `grid` lists a calendar month's
 * events as rows of an editable grid. `week-agenda` is the week as seven day boxes listing the events of each day.
 * `day-timeline` is the week as day rows on one day's time axis.
 */
export type SchedulerView = 'day' | 'week' | 'week-agenda' | 'day-timeline' | 'month' | 'month-list' | 'year' | 'agenda' | 'grid' | 'resource-day' | 'resource-week' | 'resource-two-weeks' | 'resource-month' | 'resource-period' | 'units' | 'units-period' | 'period';

/**
 * Whether `view` draws the time an event holds around itself, so it is also given the events the window holds through
 * a buffer alone. The day-cell and list views place an event by its own times and must not take one that is not in the
 * window at all.
 */
export const drawsBuffers = (view: SchedulerView): boolean => view !== 'month' && view !== 'month-list' && view !== 'week-agenda' && view !== 'year' && view !== 'agenda' && view !== 'grid';

/**
 * The half-open range `[from, to)` of whole days that holds `date`, as 4 days or 2 weeks from a week start. `weekStart`
 * is the component's, 0 Sunday to 6 Saturday.
 */
export type SchedulerPeriod = (date: WallTime, weekStart: number) => WallRange;

/** The time axis of the `resource-period` view. */
export interface SchedulerResourcePeriod {
  /** The days shown for a date, as `SchedulerOptions.period` gives them. */
  readonly range: SchedulerPeriod;
  /**
   * One cell: `{ unit: 'hour', step: 6 }`, `{ unit: 'day' }`, `{ unit: 'week' }`. Events move and resize by
   * `snapMinutes` under cells of minutes or hours, and by whole days under longer ones.
   */
  readonly step: UnitStep;
  /** The narrowest a cell is drawn, in px; the axis scrolls across past it. Default 40 for hours, else 48. */
  readonly minCellWidth?: number;
}

/** The days and the columns of the `units-period` view. */
export interface SchedulerUnitsPeriod {
  /** The days shown for a date, as `SchedulerOptions.period` gives them. Default the week. */
  readonly range?: SchedulerPeriod;
  /** Days of the range to draw, such as the two days of a fair, given each one's midnight. Default every day `hiddenWeekdays` leaves. */
  readonly showDay?: (day: WallTime) => boolean;
  /** What the upper header row holds: each day over its resources (`date`), or each resource over its days. Default `date`. */
  readonly order?: 'date' | 'resource';
  /** Leaves out the resources with no event on the shown days, and "Unassigned" too while another column is drawn. Default false. */
  readonly hideEmpty?: boolean;
  /** The narrowest a column is drawn, in px; the view scrolls across past it and draws the columns in sight. Default 120. */
  readonly minColumnWidth?: number;
}

export interface RangeOptions {
  /** First day of a week, 0 Sunday to 6 Saturday. Default 1, Monday. */
  readonly weekStart?: number;
  /** Days the agenda lists from the date. Default 12. */
  readonly agendaDays?: number;
  /** Weeks the `month` view shows from the one holding the date, in place of the weeks of its month. */
  readonly monthWeeks?: number;
  /** Required by the `period` view. */
  readonly period?: SchedulerPeriod;
  /** Required by the `resource-period` view. */
  readonly resourcePeriod?: SchedulerResourcePeriod;
  /** The days of the `units-period` view. Default the week. */
  readonly unitsPeriod?: SchedulerUnitsPeriod;
  /** `Intl` calendar id of the month, grid and year views' months and years, such as `persian`. Default Gregorian. */
  readonly calendarSystem?: string;
}

/** The week holding `date`. */
const week: SchedulerPeriod = (date, weekStart) => viewRange('week', date, { weekStart });

function periodOf(view: SchedulerView, date: WallTime, options: RangeOptions): WallRange {
  const of = view === 'period' ? options.period : view === 'units-period' ? (options.unitsPeriod?.range ?? week) : options.resourcePeriod?.range;
  if (!of) throw new TypeError(view === 'period' ? "the 'period' view needs a period function" : "the 'resource-period' view needs resourcePeriod");
  const r = of(date, options.weekStart ?? 1);
  if (!(r.from <= date && date < r.to) || r.from % DAY !== 0 || r.to % DAY !== 0) throw new RangeError('a period must be whole days holding its date');
  return r;
}

const midnight = (t: WallTime): WallTime => (Math.floor(t / DAY) * DAY) as WallTime;

/** Steps stay in the years 1 to 9999, where every Gregorian day and week view's range is defined. */
const FIRST = new Date(0).setUTCFullYear(1, 0, 1);
const END = new Date(0).setUTCFullYear(10000, 0, 1);

/**
 * The wall-time window a view shows for `date`: its day (also for the units view), its week (also for the week agenda, day timeline and `resource-week`) or two, the whole weeks of its month grid
 * (the same weeks `monthGrid` lays out) or `monthWeeks` weeks from its own, its calendar month (grid, `month-list`, `resource-month`), its calendar year (months and years in `calendarSystem`), `agendaDays` days from it, or the range `period`, `unitsPeriod` or `resourcePeriod` gives.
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
    case 'resource-two-weeks':
      return span(startOfWeek(date, options.weekStart), 14);
    case 'agenda':
      return span(midnight(date), options.agendaDays ?? 12);
    case 'month': {
      if (options.monthWeeks !== undefined) return span(startOfWeek(date, options.weekStart), 7 * checkedWeeks(options.monthWeeks));
      const m = calendarCell('month', date, options.calendarSystem);
      const from = startOfWeek(m.from, options.weekStart);
      const last = startOfWeek((m.to - DAY) as WallTime, options.weekStart);
      return span(from, (last - from) / DAY + 7);
    }
    case 'grid':
    case 'month-list':
    case 'resource-month':
      return calendarCell('month', date, options.calendarSystem);
    case 'year':
      return calendarCell('year', date, options.calendarSystem);
    case 'period':
    case 'units-period':
    case 'resource-period':
      return periodOf(view, date, options);
  }
}

/**
 * `date` moved one view length: a day, a week, two weeks, a calendar month or year (the same month of the year and day of the month,
 * clamped to the month's length; months and years in `calendarSystem`), `monthWeeks` weeks, or the agenda's days. A period goes to the next
 * one's start, its `to`, or to the previous one's: the period holding the day before, when that one ends at this start,
 * else the same length back. A step that would leave the years 1 to 9999, or whose calendar month or year would leave the
 * contract range [0000-12-25, 10000-01-08) of `calendarCell`, returns `date`.
 */
export function stepDate(view: SchedulerView, date: WallTime, dir: 1 | -1, options: RangeOptions = {}): WallTime {
  const t = step(view, date, dir, options);
  return t < FIRST || t >= END ? date : t;
}

function step(view: SchedulerView, date: WallTime, dir: 1 | -1, options: RangeOptions): WallTime {
  if (view === 'month' && options.monthWeeks !== undefined) return (date + dir * 7 * checkedWeeks(options.monthWeeks) * DAY) as WallTime;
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
    case 'resource-two-weeks':
      return (date + dir * 14 * DAY) as WallTime;
    case 'agenda':
      return (date + dir * (options.agendaDays ?? 12) * DAY) as WallTime;
    case 'month':
    case 'grid':
    case 'month-list':
    case 'resource-month':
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
    case 'period':
    case 'units-period':
    case 'resource-period': {
      const r = periodOf(view, date, options);
      if (dir === 1) return r.to;
      const before = periodOf(view, (r.from - DAY) as WallTime, options);
      return before.to === r.from ? before.from : ((2 * r.from - r.to) as WallTime);
    }
  }
}

const LONG: ReadonlySet<UnitStep['unit']> = new Set(['day', 'week', 'month', 'quarter', 'year']);
/** Whether cells of `u` are a day or longer, so a gesture there moves by whole days. */
export const byDays = (u: UnitStep): boolean => LONG.has(u.unit);

/** The header rows of a lane view, the cells last, and the narrowest cell in px. */
export function laneCells(view: SchedulerView, range: WallRange, period: SchedulerResourcePeriod | undefined): { readonly rows: readonly UnitStep[]; readonly minCellPx: number } {
  const days = (range.to - range.from) / DAY;
  const cell: UnitStep = view === 'resource-period' && period ? period.step : { unit: view === 'resource-day' || view === 'day-timeline' ? 'hour' : 'day' };
  const { unit } = cell;
  // What the cells' own labels leave out: the day of an hour, the month of a day, the year of a month.
  const over: UnitStep['unit'] | undefined = !byDays(cell) ? (days > 1 && view !== 'day-timeline' ? 'day' : undefined) : unit === 'day' ? (days > 31 ? 'month' : undefined) : unit === 'week' ? 'month' : unit === 'year' ? undefined : 'year';
  const own = view === 'resource-period' ? period?.minCellWidth : undefined;
  return { rows: over ? [{ unit: over }, cell] : [cell], minCellPx: own ?? (view === 'resource-week' ? 100 : unit === 'hour' ? 40 : 48) };
}
