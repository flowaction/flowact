import type { WallTime } from '@flowact/recurrence';
import type { TimeValue } from './value.ts';

const MINUTE = 60_000;
const DAY = 86_400_000;
const dayOf = (t: number): number => Math.floor(t / DAY) * DAY;

/** The date-only value of the day `v` falls on: that day's 00:00. */
export const toDateOnly = (v: TimeValue): TimeValue => (v.dateOnly ? v : { wall: dayOf(v.wall) as WallTime, dateOnly: true });

/**
 * The wall time `v` bounds a span at. With `end` the bound is exclusive: a date-only end is inclusive, so it bounds at
 * the next day's 00:00.
 */
export const readBound = (v: TimeValue, end: boolean): WallTime => (end && v.dateOnly ? v.wall + DAY : v.wall) as WallTime;

/**
 * The value that writes bound `t` (read as `readBound` reads it) over `now`, what the field reads; undefined when `now`
 * already holds it. The value is date-only when `now` is, or when `now` is empty and `fieldDateOnly` is set. A
 * date-only start is the day of `t`, a date-only end the day of the minute before `t`, and either compares by day.
 */
export function writeBound(now: TimeValue | undefined, t: number, end: boolean, fieldDateOnly?: boolean): TimeValue | undefined {
  const at = now ? readBound(now, end) : Number.NaN;
  if (!(now ? now.dateOnly : fieldDateOnly === true)) return t === at ? undefined : { wall: t as WallTime, dateOnly: false };
  const day = dayOf(end ? t - MINUTE : t);
  return day === dayOf(end ? at - MINUTE : at) ? undefined : { wall: day as WallTime, dateOnly: true };
}
