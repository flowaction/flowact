import type { WallRange, WallTime } from '@flowact/recurrence';
import type { Minute } from '@flowact/scheduling';
import { dateText, type DateTextOptions } from '@flowact/time';
import { addUnits, unitStart, type UnitStep, type ZoomLevel } from '@flowact/timeline';

const MINUTE = 60_000;
const DAY = 86_400_000;

/** A shown range and its axis: a day of hours, a week of days, a month of days under weeks, a quarter of weeks under months. */
export type TimelinePreset = 'day' | 'week' | 'month' | 'quarter';

interface Preset {
  /** The range is one cell of this unit. */
  readonly range: UnitStep;
  /** Header rows, the cells last. */
  readonly rows: readonly UnitStep[];
  /** The axis fits the pane but never makes a cell (the last row's) narrower than this, and scrolls across past it. */
  readonly minCellPx: number;
  /** What a drag snaps to: 15 minutes under hour cells, whole days keeping the time of day under day cells and up. */
  readonly snap: UnitStep;
}

const PRESETS: Record<TimelinePreset, Preset> = {
  day: { range: { unit: 'day' }, rows: [{ unit: 'hour' }], minCellPx: 40, snap: { unit: 'minute', step: 15 } },
  week: { range: { unit: 'week' }, rows: [{ unit: 'day' }], minCellPx: 48, snap: { unit: 'day' } },
  month: { range: { unit: 'month' }, rows: [{ unit: 'week' }, { unit: 'day' }], minCellPx: 32, snap: { unit: 'day' } },
  quarter: { range: { unit: 'quarter' }, rows: [{ unit: 'month' }, { unit: 'week' }], minCellPx: 40, snap: { unit: 'day' } },
};

/** Every preset, finest first. */
export const PRESET_NAMES = Object.keys(PRESETS) as readonly TimelinePreset[];

const minute = (t: number) => Math.floor(t / MINUTE) as Minute;

/**
 * The one calendar of the dates shown and the month and quarter presets: `calendarSystem`, else the default calendar of
 * `locale` (the runtime's when undefined), as Intl names it. Undefined for Gregorian (`gregory`, `iso8601`), which the
 * timeline functions take as no calendar. Throws RangeError for a `calendarSystem` Intl does not know, and for a
 * `fiscalYearStart` outside 1..12 or past 1 with another calendar.
 */
export function presetCalendar(text: Pick<DateTextOptions, 'locale' | 'calendarSystem'> & { readonly fiscalYearStart?: number }): string | undefined {
  if (text.calendarSystem !== undefined) unitStart({ unit: 'month' }, 0 as Minute, 1, text.calendarSystem);
  const id = dateText(text, {}).resolvedOptions().calendar;
  const calendar = id === 'gregory' || id === 'iso8601' ? undefined : id;
  if ((text.fiscalYearStart ?? 1) !== 1) unitStart({ unit: 'quarter', fiscalYearStart: text.fiscalYearStart! }, 0 as Minute, 1, calendar);
  return calendar;
}

/** The presets of `calendar` (`presetCalendar`): every one, but the quarter for a calendar with no quarters (`@flowact/data` `bucketStart`). */
export function presetsOf(calendar: string | undefined): readonly TimelinePreset[] {
  if (calendar === undefined) return PRESET_NAMES;
  try {
    unitStart({ unit: 'quarter' }, 0 as Minute, 1, calendar);
    return PRESET_NAMES;
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    return PRESET_NAMES.filter((p) => p !== 'quarter');
  }
}

/**
 * The range of `preset` around `date`: the day, the week from its `weekStart` day, the month, or the quarter. With `calendarSystem` (`presetCalendar`), the month and the quarter of that calendar; with `fiscalYearStart`, the quarter of a year that starts that month.
 */
export function presetRange(preset: TimelinePreset, date: WallTime, weekStart = 1, calendarSystem?: string, fiscalYearStart = 1): WallRange {
  const range = { ...PRESETS[preset].range, fiscalYearStart };
  const from = unitStart(range, minute(date), weekStart, calendarSystem);
  return { from: (from * MINUTE) as WallTime, to: (addUnits(range, from, 1, calendarSystem) * MINUTE) as WallTime };
}

/**
 * `date` moved by `n` ranges of `preset`, the day of month clamped to the month's last day. With
 * `calendarSystem`, a month or quarter move lands on the start of that calendar's month or quarter.
 */
export function shiftDate(preset: TimelinePreset, date: WallTime, n: number, calendarSystem?: string): WallTime {
  return (addUnits(PRESETS[preset].range, minute(date), n, calendarSystem) * MINUTE) as WallTime;
}

/** The zoom of `preset` for `range` in a pane `paneWidth` px wide, `hidden` minutes of the range drawn zero wide. */
export function presetZoom(preset: TimelinePreset, range: WallRange, paneWidth: number, hidden = 0): ZoomLevel {
  const { rows, minCellPx } = PRESETS[preset];
  const cellDays = addUnits(rows.at(-1)!, 0 as Minute, 1) / 1440;
  const days = (range.to - range.from) / DAY;
  const shown = days - hidden / 1440;
  return { name: preset, rows, pxPerDay: Math.max(minCellPx / cellDays, paneWidth / (shown > 0 ? shown : days)) };
}

/** What a drag snaps to under `preset`. */
export const presetSnap = (preset: TimelinePreset): UnitStep => PRESETS[preset].snap;
