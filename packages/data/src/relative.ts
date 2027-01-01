/** The dates a filter that moves with the day stands for. */
import { toWall, type Instant, type WallTime } from '@flowact/recurrence';
import { bucketEnd, bucketStart, type BucketOptions } from './bucket.ts';
import type { ColumnFilter, RelativeFilter } from './provider.ts';

export interface RelativeDatesOptions extends BucketOptions {
  /** The zone whose day is today. */
  readonly zone: string;
  /** Default: the clock. */
  readonly now?: Instant;
}

const DAY = 86_400_000;
const iso = (t: number): string => new Date(t).toISOString().slice(0, 10);

/**
 * `filter` as the two dates it covers on the day it is `now` in `zone`, with weeks from `weekStart` (default Monday) and
 * the months, quarters and years of `calendarSystem`. A calendar without quarters takes the Gregorian ones.
 */
export function relativeDates({ unit, from, to }: RelativeFilter, { zone, now = Date.now() as Instant, weekStart, calendarSystem }: RelativeDatesOptions): Extract<ColumnFilter, { kind: 'date' }> {
  let by: BucketOptions = { ...(weekStart !== undefined && { weekStart }), ...(calendarSystem !== undefined && { calendarSystem }) };
  const today = toWall(now, zone);
  let start: number;
  try {
    start = bucketStart(unit, today, by);
  } catch (error) {
    if (unit !== 'quarter' || calendarSystem === undefined) throw error;
    by = {};
    start = bucketStart(unit, today, by);
  }
  const cell = (n: number): number => {
    if (unit === 'day' || unit === 'week') return start + n * (unit === 'day' ? 1 : 7) * DAY;
    let t = start;
    for (let i = 0; i < n; i++) t = bucketEnd(unit, t as WallTime, by);
    for (let i = 0; i > n; i--) t = bucketStart(unit, (t - DAY) as WallTime, by);
    return t;
  };
  return { kind: 'date', from: iso(cell(from)), to: iso(cell(to + 1) - DAY) };
}
