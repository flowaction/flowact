import { bucketEnd, bucketStart, deriveBuckets, type BucketOptions, type BucketUnit } from '@flowact/data';
import type { WallRange, WallTime } from '@flowact/recurrence';
import type { TimeValue } from '@flowact/time';
import { countScale } from './axis.ts';
import type { RecordData } from './chart.ts';

/** A record's time and what it adds to its day. */
export interface DayValue {
  readonly time: TimeValue;
  readonly amount: number;
}

/** A calendar heatmap: whole days in week columns of 7 rows from `weekStart`. */
export interface Calendar {
  /** The whole days drawn, [from, to). */
  readonly from: WallTime;
  readonly to: WallTime;
  /** The first column's week start, on or before `from`. */
  readonly start: WallTime;
  readonly weeks: number;
  /** Every day drawn, in date order, with the sum of its values, or null for a day without values. */
  readonly days: readonly { readonly from: WallTime; readonly column: number; readonly row: number; readonly value: number | null }[];
  /** Month and year starts in the calendar system, each in the column holding it; the first may start before `from`, in column 0. */
  readonly months: readonly CalendarStart[];
  readonly years: readonly CalendarStart[];
  /** How many values are on the days drawn, and the first and last of them. */
  readonly count: number;
  readonly first: TimeValue | undefined;
  readonly last: TimeValue | undefined;
  /** The largest day sum, 0 without values. */
  readonly peak: number;
}

export interface CalendarStart {
  readonly start: WallTime;
  readonly column: number;
}

const DAY = 86_400_000;
const WEEK = 7 * DAY;
/** Each day is one rect; past this a calendar is a data mistake (one stray far-off date), not a picture. */
const MAX_DAYS = 10_000;
/** 0001-01-01 and 10000-01-01 as wall times: the years a day bucket holds. */
const YEAR_1 = -62135596800000;
const YEAR_10000 = 253402300800000;

/** The default color ramp, lightest first: one blue hue that darkens by 1.5:1 or more a step, so the order holds without color vision. */
export const HEAT = ['#c8e1fb', '#85b6e9', '#3f83cb', '#135298'];

/**
 * The values of `data` in `zone`, read once: each record with a time, and its `amount` (1 without one). A record whose
 * time is empty or unreadable is left out. Throws RangeError for an amount that is not a finite number of at least 0, a
 * time outside years 1 to 9999, or values over more than 10,000 days.
 */
export function readDays<R>(data: RecordData<R>, zone: string): DayValue[] {
  const out: DayValue[] = [];
  let lo = Infinity;
  let hi = -Infinity;
  let total = 0;
  for (const r of data.records) {
    const time = data.time.read(r, zone);
    if (!time) continue;
    if (!(time.wall >= YEAR_1 && time.wall < YEAR_10000)) throw new RangeError(`calendar time must lie in years 1 to 9999: ${time.wall}`);
    const amount = data.amount ? data.amount(r) : 1;
    if (!(Number.isFinite(amount) && amount >= 0)) throw new RangeError(`amount must be a finite number of at least 0: ${amount}`);
    total += amount;
    // A day sum is at most the total, so a total the 1e-9 rounding keeps finite keeps every day and level finite.
    if (!Number.isFinite(total * 1e9)) throw new RangeError(`calendar amounts must sum to less than 1e299: ${total}`);
    out.push({ time, amount });
    lo = Math.min(lo, time.wall);
    hi = Math.max(hi, time.wall);
  }
  const days = out.length === 0 ? 0 : (bucketStart('day', hi as WallTime) - bucketStart('day', lo as WallTime)) / DAY + 1;
  if (days > MAX_DAYS) throw new RangeError(`calendar values span ${days} days, more than ${MAX_DAYS}`);
  return out;
}

const startsIn = (unit: BucketUnit, range: WallRange, options: BucketOptions): WallTime[] => deriveBuckets([], { time: () => null, by: { ...options, unit, range } }).buckets.map((b) => b.from);

/**
 * The calendar of `values`: the whole days from the first value's through the last's, or those `shown` meets. Undefined
 * without values or `shown`. A `shown` over more than 10,000 days draws no day but still counts its values.
 */
export function calendarOf(values: readonly DayValue[], options: BucketOptions, shown?: WallRange): Calendar | undefined {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    lo = Math.min(lo, v.time.wall);
    hi = Math.max(hi, v.time.wall);
  }
  if (!shown && values.length === 0) return undefined;
  const from = bucketStart('day', (shown ? shown.from : lo) as WallTime);
  const to = bucketEnd('day', (shown ? shown.to - 1 : hi) as WallTime);
  let count = 0;
  let first: TimeValue | undefined;
  let last: TimeValue | undefined;
  for (const { time } of values) {
    if (!(from <= time.wall && time.wall < to)) continue;
    count++;
    if (!first || time.wall < first.wall) first = time;
    if (!last || time.wall > last.wall) last = time;
  }
  const start = bucketStart('week', from, options);
  const column = (t: number): number => Math.floor((Math.max(t, from) - start) / WEEK);
  const stats = { from, to, start, count, first, last };
  // Limit: a pressed range over 10,000 days draws nothing; give such a range a coarser chart if it matters.
  if ((to - from) / DAY > MAX_DAYS) return { ...stats, weeks: 0, days: [], months: [], years: [], peak: 0 };
  const buckets = deriveBuckets(values, { time: (v) => v.time.wall, by: { ...options, unit: 'day', range: { from, to } }, aggregates: [{ key: 'sum', fn: 'sum', value: (v) => v.amount }] }).buckets;
  const days = buckets.map((b) => {
    const offset = (b.from - start) / DAY;
    // Rounded so float residue such as 1/60 + 549/60 + 50/60 = 10.000000000000002 does not cross a level edge; `+ 0` turns -0 into 0.
    const value = b.count === 0 ? null : Math.round((b.aggregates.sum as number) * 1e9) / 1e9 + 0;
    return { from: b.from, column: Math.floor(offset / 7), row: offset % 7, value };
  });
  const range = { from, to };
  return {
    ...stats,
    weeks: column(to - DAY) + 1,
    days,
    months: startsIn('month', range, options).map((s) => ({ start: s, column: column(s) })),
    years: startsIn('year', range, options).map((s) => ({ start: s, column: column(s) })),
    peak: days.reduce((m, d) => Math.max(m, d.value ?? 0), 0),
  };
}

export interface HeatScale {
  /** Level i, from 1, holds sums above (i - 1) * step up to i * step; level 1 holds 0 too. */
  readonly step: number;
  /** Each level's slot of the 4-color ramp, from 1, lightest first; the top level is always slot 4. */
  readonly slots: readonly number[];
  /** The level of a day's sum. */
  level(sum: number): number;
}

/**
 * The color levels up to `peak`: the count axis's step of 1, 2, 5, 10 ... in at most 4 levels, with a top of at least 1.
 * With every sum 0 the one level is the lightest slot, so zeros never read as the most.
 */
export function heatScale(peak: number): HeatScale {
  const { step, top } = countScale(Math.max(peak, 1));
  const levels = top / step;
  return {
    step,
    slots: peak === 0 ? [1] : Array.from({ length: levels }, (_, i) => Math.ceil(((i + 1) * HEAT.length) / levels)),
    level: (sum) => Math.max(1, Math.ceil(sum / step)),
  };
}
