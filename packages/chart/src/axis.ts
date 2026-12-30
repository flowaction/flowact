import { MINUTES_PER_DAY, type Minute } from '@flowact/scheduling';
import { dateText, type DateFields, type DateTextOptions, type TimeValue, type WallTime } from '@flowact/time';
import { cellsIn, scaleWidth, timeAt, timeScale, unitStart, xOf, type Direction, type UnitStep } from '@flowact/timeline';

const MINUTE = 60_000;

/** A row of ticks: which cells, and how each one's start is written. */
interface TickUnit extends UnitStep {
  readonly fields: DateFields;
}

/**
 * One way to mark the axis: `minor` cells labelled under the plot, `major` cells under them naming the date the minor
 * labels leave out. `minutes` is the shortest minor cell and `minPx` the width its label needs.
 */
interface Level {
  readonly minor: TickUnit;
  readonly major?: TickUnit;
  readonly minutes: number;
  readonly minPx: number;
}

const DAY: TickUnit = { unit: 'day', fields: { dateStyle: 'medium' } };
const MONTH: TickUnit = { unit: 'month', fields: { month: 'long', year: 'numeric' } };
const YEAR: TickUnit = { unit: 'year', fields: { year: 'numeric' } };
const hours = (step: number): Level => ({ minor: { unit: 'hour', step, fields: { hour: 'numeric' } }, major: DAY, minutes: step * 60, minPx: 44 });
const years = (step: number): Level => ({ minor: { ...YEAR, step }, minutes: step * 365 * MINUTES_PER_DAY, minPx: 44 });

/**
 * Finest first. The first level whose minor cells fit their labels wins. Year steps run to 100,000 so one stray far-off
 * value still gives a few cells, not one per year. Under `calendarSystem` years take step 1 only (`timeScale`).
 */
const LEVELS: readonly Level[] = [
  hours(1),
  hours(2),
  hours(3),
  hours(6),
  hours(12),
  { minor: { unit: 'day', fields: { day: 'numeric' } }, major: MONTH, minutes: MINUTES_PER_DAY, minPx: 28 },
  { minor: { unit: 'week', fields: { month: 'short', day: 'numeric' } }, major: MONTH, minutes: 7 * MINUTES_PER_DAY, minPx: 60 },
  { minor: { unit: 'month', fields: { month: 'short' } }, major: YEAR, minutes: 28 * MINUTES_PER_DAY, minPx: 44 },
  ...[1, 10, 100, 1000, 10_000].flatMap((n) => [years(n), years(2 * n), years(5 * n)]),
  years(100_000),
];

export interface AxisOptions extends Omit<DateTextOptions, 'timeZone'> {
  /** The one calendar of tick text and of month and year cells, from `chartCalendar`. */
  readonly calendarSystem: string;
  /** 0 is Sunday. Week ticks start on this day. */
  readonly weekStart: number;
  /** `rtl`: time runs right to left. Default `ltr`. */
  readonly direction?: Direction;
}

/** The calendar timeline cells take: undefined for Gregorian ids, whose cells keep the arithmetic path and every step. */
const cellCalendar = (id: string): string | undefined => (id.toLowerCase() === 'gregory' || id.toLowerCase() === 'iso8601' ? undefined : id);

/**
 * The one calendar of tick text and of month and year cells: `calendarSystem`, else the `Intl` default of `locale`, else of the runtime locale. Throws RangeError for an id
 * the runtime or `@flowact/data` buckets do not take.
 */
export function chartCalendar(locale: string | undefined, calendarSystem: string | undefined): string {
  const id = calendarSystem ?? dateText(locale === undefined ? {} : { locale }, {}).resolvedOptions().calendar;
  const cells = cellCalendar(id);
  if (cells !== undefined) unitStart({ unit: 'year' }, 0 as Minute, 1, cells);
  return id;
}

/** A labelled cell: its wall-clock start and end and where it is drawn. `x` and `width` cover the whole cell, even past the plot. */
export interface Tick {
  readonly start: WallTime;
  readonly end: WallTime;
  readonly x: number;
  readonly width: number;
  readonly text: string;
}

/**
 * The x axis of `values`, `width` px wide: half-open whole days on the wall clock, from the first value's day through
 * the last's, or the range it was given.
 */
export interface Axis {
  readonly from: WallTime;
  readonly to: WallTime;
  /** In date order, so right to left in `rtl`. */
  readonly minor: readonly Tick[];
  /** In date order. Empty when the minor ticks are years. */
  readonly major: readonly Tick[];
  /** The x of a wall-clock time. Linear on the wall clock, so a DST day is as wide as any other day. */
  x(wall: WallTime): number;
  /** The whole minute whose px span holds `x`, as a wall time: the inverse of `x` on whole minutes. */
  time(x: number): WallTime;
}

/**
 * The axis of `values` (walls in the chart's zone), or undefined for none. `range` replaces the span of whole days the
 * values give, and draws an axis without values. Hour ticks only when some value has a time of day. Month and year
 * ticks start and read in `calendarSystem`.
 */
export function axisOf(values: readonly TimeValue[], width: number, options: AxisOptions, range?: { readonly from: WallTime; readonly to: WallTime }): Axis | undefined {
  if ((values.length === 0 && !range) || !(width > 0)) return undefined;
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    lo = Math.min(lo, v.wall);
    hi = Math.max(hi, v.wall);
  }
  const day: UnitStep = { unit: 'day' };
  const start = range ? (Math.floor(range.from / MINUTE) as Minute) : unitStart(day, Math.floor(lo / MINUTE) as Minute);
  const end = range ? (Math.ceil(range.to / MINUTE) as Minute) : ((unitStart(day, Math.floor(hi / MINUTE) as Minute) + MINUTES_PER_DAY) as Minute);
  const pxPerMinute = width / (end - start);
  const timed = values.some((v) => !v.dateOnly);
  const { weekStart, direction } = options;
  const calendarSystem = cellCalendar(options.calendarSystem);
  // Limit: a non-Gregorian calendar keeps year step 1, so one stray far value makes one cell per year; step years in calendar terms if that matters.
  const allowed = LEVELS.filter((l) => (timed || l.minor.unit !== 'hour') && (calendarSystem === undefined || l.minor.unit !== 'year' || l.minor.step === 1));
  const level = allowed.find((l) => l.minutes * pxPerMinute >= l.minPx) ?? allowed.at(-1)!;
  const rows = level.major ? [level.major, level.minor] : [level.minor];
  const scale = timeScale({ start, end, zoom: { name: level.minor.unit, rows, pxPerDay: pxPerMinute * MINUTES_PER_DAY }, weekStart, ...(direction && { direction }), ...(calendarSystem !== undefined && { calendarSystem }) });
  const ticksOf = (u: TickUnit): Tick[] => {
    const format = dateText(options, u.fields);
    return cellsIn(scale, u, 0, scaleWidth(scale)).map((c) => {
      const wall = (c.start * MINUTE) as WallTime;
      return { start: wall, end: (c.end * MINUTE) as WallTime, x: c.x, width: c.width, text: format.format(wall) };
    });
  };
  return {
    from: (start * MINUTE) as WallTime,
    to: (end * MINUTE) as WallTime,
    minor: ticksOf(level.minor),
    major: level.major ? ticksOf(level.major) : [],
    x: (wall) => xOf(scale, wall / MINUTE),
    time: (x) => (timeAt(scale, x) * MINUTE) as WallTime,
  };
}

/** The count axis: the first step of 1, 2, 5, 10, 20 ... that reaches `max` in at most 4 lines, and that top. */
export function countScale(max: number): { readonly step: number; readonly top: number } {
  for (let p = 1; ; p *= 10) {
    for (const m of [1, 2, 5]) if (max <= 4 * m * p) return { step: m * p, top: Math.ceil(max / (m * p)) * m * p };
  }
}
