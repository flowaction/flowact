import { bucketEnd, bucketStart, type BucketOptions } from '@flowact/data';
import { civilFromMinute, epochDayOf, MINUTES_PER_DAY, minuteFromCivil, weekdayOf, type Minute, type WorkCalendar } from '@flowact/scheduling';

export type TimeUnit = 'minute' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';

/** A unit and how many of them one cell spans. Minute, hour, month and quarter steps align to and must divide their parent (15 minutes to the hour, 6 hours to the day); day, week and year steps count from the epoch. */
export interface UnitStep {
  readonly unit: TimeUnit;
  readonly step?: number;
  /**
   * The month a fiscal year starts with, 1 January to 12 December: quarter and year cells, and month cells of a step
   * past 1, start from it. Gregorian only. Default 1.
   */
  readonly fiscalYearStart?: number;
}

/** What a `scaleText` option is asked about: a header cell, its whole time even where the axis cuts it, and the text it shows without the option. */
export interface ScaleTextCell extends UnitStep, TimeSpan {
  readonly text: string;
}

/** A zoom level: header rows from the widest unit down, and the horizontal density. */
export interface ZoomLevel {
  readonly name: string;
  readonly rows: readonly UnitStep[];
  readonly pxPerDay: number;
}

/** Default zoom levels: each level is a pair of header rows. */
export const ZOOM_LEVELS: readonly ZoomLevel[] = [
  { name: 'hour', rows: [{ unit: 'day' }, { unit: 'hour' }], pxPerDay: 24 * 40 },
  { name: 'day', rows: [{ unit: 'month' }, { unit: 'day' }], pxPerDay: 40 },
  { name: 'week', rows: [{ unit: 'month' }, { unit: 'week' }], pxPerDay: 12 },
  { name: 'month', rows: [{ unit: 'year' }, { unit: 'month' }], pxPerDay: 4 },
  { name: 'quarter', rows: [{ unit: 'year' }, { unit: 'quarter' }], pxPerDay: 1.5 },
  { name: 'year', rows: [{ unit: 'year' }], pxPerDay: 0.5 },
];

/**
 * A zoom for `rows` that fits `days` into a pane `paneWidth` px wide and never makes a cell of the last row narrower than
 * `minCellPx`, so the axis scrolls across past it. Of `days`, `hidden` are drawn zero wide.
 */
export function fitZoom(name: string, rows: readonly UnitStep[], minCellPx: number, days: number, paneWidth: number, hidden = 0): ZoomLevel {
  const cellDays = addUnits(rows.at(-1)!, 0 as Minute, 1) / MINUTES_PER_DAY;
  return { name, rows, pxPerDay: Math.max(minCellPx / cellDays, paneWidth / (days > hidden ? days - hidden : days)) };
}

/** A time axis, linear between hidden spans: x = (t - origin - hidden minutes before t) * pxPerMinute. */
export interface TimeScale {
  readonly origin: Minute;
  readonly end: Minute;
  readonly pxPerMinute: number;
  readonly rows: readonly UnitStep[];
  /** 0 is Sunday. Week cells start on this day. */
  readonly weekStart: number;
  /** `Intl` calendar id of month, quarter and year cells. Undefined is Gregorian. */
  readonly calendarSystem?: string;
  /** Drawn zero wide, in time order, inside `[origin, end)`, never touching each other. */
  readonly hidden?: readonly HiddenSpan[];
  /** `rtl`: time runs right to left, and the x of a time is the scale width minus its `ltr` x. Undefined is `ltr`. */
  readonly direction?: Direction;
}

/** The values of CSS `direction`. A component reads its host's computed style once at creation. */
export type Direction = 'ltr' | 'rtl';

export interface TimeSpan {
  readonly start: Minute;
  readonly end: Minute;
}

/** A span of time the axis skips. `shift`: hidden minutes from the origin through this span's end. */
export interface HiddenSpan extends TimeSpan {
  readonly shift: number;
}

/** A header cell. x and width cover the whole cell even when it extends past the window. */
export interface TickCell extends TimeSpan {
  readonly x: number;
  readonly width: number;
}

export interface TickRow extends UnitStep {
  readonly cells: readonly TickCell[];
}

export interface ScaleOptions {
  readonly start: Minute;
  readonly end: Minute;
  readonly zoom: ZoomLevel;
  readonly weekStart?: number;
  /**
   * `Intl` calendar id such as `persian`: month, quarter and year cells start where `@flowact/data` `bucketStart`
   * says. Those rows then take step 1 only, and a quarter row needs a calendar whose months are always 1 to 12.
   * Either mismatch, or an id Intl does not know, throws RangeError here. Undefined is Gregorian.
   */
  readonly calendarSystem?: string;
  /** Bottom-row cells with no working minute on this calendar are drawn zero wide. */
  readonly hideNonWorking?: WorkCalendar;
  readonly direction?: Direction;
}

export function timeScale({ start, end, zoom, weekStart = 1, calendarSystem, hideNonWorking, direction }: ScaleOptions): TimeScale {
  if (!(end > start)) throw new RangeError(`scale end must be after start: ${start}..${end}`);
  if (!(zoom.pxPerDay > 0 && Number.isFinite(zoom.pxPerDay))) throw new RangeError(`pxPerDay must be positive: ${zoom.pxPerDay}`);
  if (!Number.isInteger(weekStart) || weekStart < 0 || weekStart > 6) throw new RangeError(`weekStart must be 0..6: ${weekStart}`);
  for (const r of zoom.rows) {
    stepOf(r);
    const c = inCalendar(r, calendarSystem);
    if (c) bucketStart(c.unit, 0 as Wall, c.options); // an unknown id or a quarter row without quarters fails here, not on scroll
  }
  if (direction !== undefined && direction !== 'ltr' && direction !== 'rtl') throw new RangeError(`direction must be ltr or rtl: ${String(direction)}`);
  const scale = {
    origin: start,
    end,
    pxPerMinute: zoom.pxPerDay / MINUTES_PER_DAY,
    rows: zoom.rows,
    weekStart,
    ...(calendarSystem !== undefined && { calendarSystem }),
    ...(direction === 'rtl' && { direction }),
  };
  return hideNonWorking ? { ...scale, hidden: hiddenSpans(hideNonWorking, zoom.rows.at(-1) ?? { unit: 'day' }, start, end, weekStart, calendarSystem) } : scale;
}

/** The cells of `u` wholly inside a gap between working intervals, merged and clipped to `[start, end)`. */
function hiddenSpans(calendar: WorkCalendar, u: UnitStep, start: Minute, end: Minute, weekStart: number, calendarSystem: string | undefined): HiddenSpan[] {
  const ceil = (t: Minute): Minute => {
    const s = unitStart(u, t, weekStart, calendarSystem);
    return s === t ? s : addUnits(u, s, 1, calendarSystem);
  };
  const lo = unitStart(u, start, weekStart, calendarSystem);
  const hi = ceil(end);
  const out: HiddenSpan[] = [];
  let shift = 0;
  let from = lo;
  for (const [a, b] of [...calendar.workingIntervals(lo, hi), [hi, hi] as const]) {
    const s = Math.max(ceil(from), start) as Minute;
    const e = Math.min(unitStart(u, a, weekStart, calendarSystem), end) as Minute;
    if (e > s) {
      shift += e - s;
      out.push({ start: s, end: e, shift });
    }
    from = b;
  }
  return out;
}

/** Index of the last element for which `before` holds, -1 if none; `before` must hold on a prefix. */
function lastWhere<T>(list: readonly T[], before: (v: T) => boolean): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (before(list[mid]!)) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/** The same in both directions. */
export function scaleWidth(scale: TimeScale): number {
  return (scale.end - scale.origin - (scale.hidden?.at(-1)?.shift ?? 0)) * scale.pxPerMinute;
}

/** Maps an `ltr` x to the scale's direction and back; the identity for `ltr`. */
export function mirrorX(scale: TimeScale, x: number): number {
  return scale.direction === 'rtl' ? scaleWidth(scale) - x : x;
}

/** A time inside a hidden span maps to the x of the span's end, so the span folds to one x. */
export function xOf(scale: TimeScale, t: number): number {
  return mirrorX(scale, ltrX(scale, t));
}

/** `xOf` as if the scale were `ltr`. */
export function ltrX(scale: TimeScale, t: number): number {
  const hidden = scale.hidden ?? [];
  const h = hidden[lastWhere(hidden, (s) => s.start <= t)];
  return h ? (Math.max(t, h.end) - scale.origin - h.shift) * scale.pxPerMinute : (t - scale.origin) * scale.pxPerMinute;
}

/** The fractional time at `x`. A hidden span's x gives its end, so no hidden time comes back. */
export function minuteAt(scale: TimeScale, x: number): number {
  return unfold(scale, mirrorX(scale, x) / scale.pxPerMinute);
}

function unfold(scale: TimeScale, visible: number): number {
  const hidden = scale.hidden ?? [];
  const h = hidden[lastWhere(hidden, (s) => s.end - scale.origin - s.shift <= visible)];
  return scale.origin + visible + (h ? h.shift : 0);
}

/** The minute whose pixel span between `xOf(t)` and `xOf(t + 1)` holds `x`, the `xOf(t)` side closed. Exact inverse of `xOf` on whole visible minutes. */
export function timeAt(scale: TimeScale, x: number): Minute {
  return ltrTimeAt(scale, mirrorX(scale, x));
}

function ltrTimeAt(scale: TimeScale, x: number): Minute {
  const m = x / scale.pxPerMinute;
  const r = Math.round(m);
  return unfold(scale, Math.abs(m - r) < 1e-6 ? r : Math.floor(m)) as Minute;
}

/** The left edge and width of `[start, end)`, the same in both directions. */
export function spanX(scale: TimeScale, start: number, end: number): { readonly x: number; readonly width: number } {
  const a = xOf(scale, start);
  const b = xOf(scale, end);
  return { x: Math.min(a, b), width: Math.abs(b - a) };
}

/** Stepped units nested in a parent must tile it, so a cell never straddles the parent boundary. */
const PARENT_SPAN: Partial<Record<TimeUnit, number>> = { minute: 60, hour: 24, month: 12, quarter: 4 };

function stepOf({ unit, step = 1, fiscalYearStart = 1 }: UnitStep): number {
  if (!Number.isInteger(fiscalYearStart) || fiscalYearStart < 1 || fiscalYearStart > 12) throw new RangeError(`fiscalYearStart must be 1..12: ${fiscalYearStart}`);
  if (!Number.isInteger(step) || step < 1) throw new RangeError(`step must be a positive integer: ${unit} ${step}`);
  const parent = PARENT_SPAN[unit];
  if (parent !== undefined && parent % step !== 0) throw new RangeError(`${unit} step ${step} must divide ${parent}`);
  return step;
}

const floorTo = (n: number, step: number): number => Math.floor(n / step) * step;

type Wall = Parameters<typeof bucketStart>[1];
const MS_PER_MINUTE = 60_000;

/** The `bucketStart` unit and options when `calendarSystem` sets the cells of `u`: month, quarter and year, step 1 only. */
function inCalendar(u: UnitStep, calendarSystem: string | undefined): { unit: 'month' | 'quarter' | 'year'; options: BucketOptions } | undefined {
  if (calendarSystem === undefined || (u.unit !== 'month' && u.unit !== 'quarter' && u.unit !== 'year')) return undefined;
  if ((u.fiscalYearStart ?? 1) !== 1) throw new RangeError(`fiscalYearStart needs the Gregorian calendar, not ${calendarSystem}`);
  if ((u.step ?? 1) !== 1) throw new RangeError(`calendarSystem takes ${u.unit} step 1 only: ${u.step}`);
  return { unit: u.unit, options: { calendarSystem } };
}

/** Start of the cell of `u` containing `t`. With `calendarSystem`, month, quarter and year cells are `@flowact/data` `bucketStart` cells. */
export function unitStart(u: UnitStep, t: Minute, weekStart = 1, calendarSystem?: string): Minute {
  const step = stepOf(u);
  const c = inCalendar(u, calendarSystem);
  if (c) return (bucketStart(c.unit, (t * MS_PER_MINUTE) as Wall, c.options) / MS_PER_MINUTE) as Minute;
  const day = epochDayOf(t);
  switch (u.unit) {
    case 'minute':
      return (t - (((t % 60) + 60) % 60) % step) as Minute;
    case 'hour': {
      const hour = Math.floor((t - day * MINUTES_PER_DAY) / 60);
      return (day * MINUTES_PER_DAY + floorTo(hour, step) * 60) as Minute;
    }
    case 'day':
      return (floorTo(day, step) * MINUTES_PER_DAY) as Minute;
    case 'week': {
      const first = day - ((weekdayOf(day) - weekStart + 7) % 7);
      return ((first - ((Math.floor(first / 7) % step) + step) % step * 7) * MINUTES_PER_DAY) as Minute;
    }
    case 'month':
    case 'quarter':
    case 'year': {
      const months = (u.unit === 'year' ? 12 : u.unit === 'quarter' ? 3 : 1) * step;
      const c = civilFromMinute(t);
      const from = (u.fiscalYearStart ?? 1) - 1;
      const first = floorTo(c.year * 12 + c.month - 1 - from, months) + from;
      return minuteFromCivil({ year: Math.floor(first / 12), month: first - floorTo(first, 12) + 1, day: 1 });
    }
  }
}

/**
 * `t` moved by `n` cells of `u`. Month, quarter and year steps keep the day of month, clamped to the month's last day.
 * With `calendarSystem`, those land on the start of the `n`th cell from the one holding `t`, and `n` 0 gives `t`.
 */
export function addUnits(u: UnitStep, t: Minute, n: number, calendarSystem?: string): Minute {
  const k = stepOf(u) * n;
  const c = inCalendar(u, calendarSystem);
  if (c) {
    let s = (t * MS_PER_MINUTE) as Wall;
    if (n < 0) {
      s = bucketStart(c.unit, s, c.options);
      for (let i = 0; i < -n; i++) s = bucketStart(c.unit, (s - 1) as Wall, c.options);
    } else for (let i = 0; i < n; i++) s = bucketEnd(c.unit, s, c.options);
    return (s / MS_PER_MINUTE) as Minute;
  }
  switch (u.unit) {
    case 'minute':
      return (t + k) as Minute;
    case 'hour':
      return (t + k * 60) as Minute;
    case 'day':
      return (t + k * MINUTES_PER_DAY) as Minute;
    case 'week':
      return (t + k * 7 * MINUTES_PER_DAY) as Minute;
    case 'month':
    case 'quarter':
    case 'year': {
      const months = u.unit === 'year' ? 12 * k : u.unit === 'quarter' ? 3 * k : k;
      const c = civilFromMinute(t);
      const index = c.year * 12 + c.month - 1 + months;
      const year = Math.floor(index / 12);
      const month = index - year * 12 + 1;
      const first = minuteFromCivil({ year, month, day: 1 });
      const last = epochDayOf(addMonth(year, month)) - epochDayOf(first);
      return minuteFromCivil({ year, month, day: Math.min(c.day, last), hour: c.hour, minute: c.minute });
    }
  }
}

function addMonth(year: number, month: number): Minute {
  return month === 12 ? minuteFromCivil({ year: year + 1, month: 1, day: 1 }) : minuteFromCivil({ year, month: month + 1, day: 1 });
}

/** The cell boundary of `u` nearest to `t`, ties to the later one. */
export function roundTo(u: UnitStep, t: Minute, weekStart = 1, calendarSystem?: string): Minute {
  const s = unitStart(u, t, weekStart, calendarSystem);
  const e = addUnits(u, s, 1, calendarSystem);
  return t - s < e - t ? s : e;
}

/** Cells of `u` intersecting the pixel window `[left, right)`, clamped to the scale, in time order (right to left in `rtl`). Smart scales: nothing outside the window is built. Hidden cells are left out. */
export function cellsIn(scale: TimeScale, u: UnitStep, left: number, right: number): readonly TickCell[] {
  const width = scaleWidth(scale);
  const [l, r] = scale.direction === 'rtl' ? [width - right, width - left] : [left, right];
  const lo = Math.max(l, 0);
  const hi = Math.min(r, width);
  const out: TickCell[] = [];
  if (!(hi > lo)) return out;
  for (let s = unitStart(u, ltrTimeAt(scale, lo), scale.weekStart, scale.calendarSystem); ltrX(scale, s) < hi; ) {
    const e = addUnits(u, s, 1, scale.calendarSystem);
    const span = spanX(scale, s, e);
    if (span.width > 0) out.push({ start: s, end: e, ...span });
    s = e;
  }
  return out;
}

/** One row per zoom row, top to bottom. */
export function ticks(scale: TimeScale, left: number, right: number): readonly TickRow[] {
  return scale.rows.map((u) => ({ ...u, cells: cellsIn(scale, u, left, right) }));
}
