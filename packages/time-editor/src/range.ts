import { instantIn, readBound, writeBound, type TimeValue } from '@flowact/time';

/**
 * A start and an end as two `TimeField`s read them; null for an empty end. A date-only end is inclusive, the suite's
 * rule (`readBound` in `@flowact/time`): a one-day range has the same start and end.
 */
export interface TimeRange {
  readonly start: TimeValue | null;
  readonly end: TimeValue | null;
}

/** Each end as its input reads it: undefined while partly entered. */
export interface Entered {
  readonly start: TimeValue | null | undefined;
  readonly end: TimeValue | null | undefined;
}

/**
 * `v`, a start or an end (`end`), as a value of the range's kind (`dateOnly`), by the suite's end rule (`readBound`,
 * `writeBound`): a timed value becomes the day it bounds at (an end, the day of the minute before it), and a date
 * becomes the 00:00 it bounds at (an inclusive end, the next day's).
 */
export const asKind = (v: TimeValue, end: boolean, dateOnly: boolean): TimeValue =>
  v.dateOnly === dateOnly ? v : (writeBound(undefined, readBound(v, end), end, dateOnly) as TimeValue);

/** The range a range editor began from: `given`, as passed, and `shown`, the same in the range's kind (`asKind`). */
export interface Began {
  readonly given: TimeRange;
  readonly shown: TimeRange;
}

/**
 * Milliseconds from `start` to `end`, two values of one kind. With `zone`, the display zone of a zoned pair, it is the
 * time between the instants a field write saves (`instantIn`), so a start in a DST gap counts from past the gap and a
 * day a clock change shortens is shorter; otherwise between wall times.
 */
export const between = (start: TimeValue, end: TimeValue, zone?: string): number =>
  zone ? instantIn(end.wall, zone, undefined) - instantIn(start.wall, zone, undefined) : end.wall - start.wall;

/** Whether `end` comes before `start` (`between` is negative). Equal ends are a one-day or zero-length range. */
export const endBeforeStart = (start: TimeValue, end: TimeValue, zone?: string): boolean => between(start, end, zone) < 0;

/**
 * The range a range editor reads from its inputs: undefined while either end is partly entered or the end comes before
 * the start (`endBeforeStart` with `zone`), so a caller writes neither end. An end that still shows its `began.shown`
 * value reads as `began.given`, so an unedited end of the other kind is not rewritten.
 */
export function readRange({ start, end }: Entered, zone?: string, began?: Began): TimeRange | undefined {
  if (start === undefined || end === undefined || (start && end && endBeforeStart(start, end, zone))) return undefined;
  const kept = (v: TimeValue | null, key: keyof TimeRange) => (began && v && v.wall === began.shown[key]?.wall ? began.given[key] : v);
  return { start: kept(start, 'start'), end: kept(end, 'end') };
}
