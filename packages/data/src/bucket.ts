/**
 * Period buckets: half-open calendar cells or consumer ranges on
 * the wall clock, each with the records whose time falls in it and their aggregates.
 */
import type { WallRange, WallTime } from '@flowact/recurrence';
import { aggregate, type Aggregate, type Aggregates, type Scalar } from './rows.ts';

export type BucketUnit = 'day' | 'week' | 'month' | 'quarter' | 'year';

export interface BucketOptions {
  /** First day of a week. 0 is Sunday, default 1. Same numbering as `@flowact/timeline` `TimeScale.weekStart`. */
  readonly weekStart?: number;
  /**
   * Calendar of month, quarter and year cells: an `Intl` calendar id such as `persian`. Default Gregorian. Same name as
   * `@flowact/time` `DateTextOptions.calendarSystem`. Cell edges stay Gregorian wall ms. Quarters need a calendar
   * whose months are always 1 to 12; any other calendar throws RangeError for `quarter`.
   */
  readonly calendarSystem?: string;
}

const DAY = 86_400_000;
/**
 * Longest cell of each unit in days: a cell start plus this lands inside the next cell. Across calendars the longest
 * month is 32 days (WebKit's `bangla`), quarter 93 (`persian`, `indian`) and year 385 (leap `hebrew`, `chinese`), each
 * shorter than any two cells in a row (the shortest two months, `ethiopic` Pagume and a 30-day month, are 35 days).
 */
const LONGEST: Readonly<Record<BucketUnit, number>> = { day: 1, week: 7, month: 31, quarter: 92, year: 366 };
const LONGEST_IN_CALENDAR: Readonly<Record<CalendarUnit, number>> = { month: 32, quarter: 93, year: 385 };

type CalendarUnit = 'month' | 'quarter' | 'year';

interface Calendar {
  readonly parts: Intl.DateTimeFormat;
  readonly quarters: boolean;
  /** Its year starts at the month where this part changes. Otherwise at month part 1. */
  readonly yearPart?: 'year' | 'relatedYear';
}

/** Normalized calendar ids whose months are always 1 to 12. */
const QUARTERED = new Set(['gregory', 'iso8601', 'japanese', 'buddhist', 'roc', 'persian', 'indian', 'islamic', 'islamic-civil', 'islamic-tbla', 'islamic-umalqura', 'islamic-rgsa']);
/** Month parts of these are names or leap labels such as `2bis`, so the year starts where the year part changes. */
const YEAR_PART: Readonly<Record<string, Calendar['yearPart']>> = { hebrew: 'year', chinese: 'relatedYear', dangi: 'relatedYear' };
const calendars = new Map<string, Calendar | null>();

/** Null for Gregorian dates (`gregory`, `iso8601`), which keep the arithmetic path. Throws RangeError for an id Intl rejects or does not know. */
function calendarOf(calendarSystem: string): Calendar | null {
  let c = calendars.get(calendarSystem);
  if (c !== undefined) return c;
  // The era asks WebKit's Indian calendars (`gujarati`, `tamil`, `bangla` ...) for the year part they otherwise leave out.
  const parts = new Intl.DateTimeFormat('en-US', { calendar: calendarSystem, timeZone: 'UTC', numberingSystem: 'latn', era: 'short', year: 'numeric', month: 'numeric', day: 'numeric' });
  const id = parts.resolvedOptions().calendar;
  const given = calendarSystem.toLowerCase();
  if (id === 'gregory' && given !== 'gregory' && given !== 'iso8601') throw new RangeError(`unknown calendarSystem: ${calendarSystem}`);
  // A calendar whose month part is a name has no month 1 to start its year at.
  const named = Number.isNaN(Number(parts.formatToParts(0).find((p) => p.type === 'month')?.value));
  const yearPart = YEAR_PART[id] ?? (named ? 'year' : undefined);
  c = id === 'gregory' || id === 'iso8601' ? null : { parts, quarters: QUARTERED.has(id), ...(yearPart && { yearPart }) };
  calendars.set(calendarSystem, c);
  return c;
}

function calendarFor(unit: BucketUnit, options: BucketOptions | undefined): Calendar | null {
  const c = options?.calendarSystem === undefined ? null : calendarOf(options.calendarSystem);
  if (unit === 'quarter' && c && !c.quarters) throw new RangeError(`calendarSystem ${options?.calendarSystem} has no quarters`);
  return c;
}

type Parts = Partial<Record<string, string>>;

function partsOf(c: Calendar, t: number): Parts {
  const out: Parts = {};
  for (const p of c.parts.formatToParts(t)) out[p.type] = p.value;
  return out;
}

/**
 * The start of the calendar month holding the midnight `day`, and its parts: the first day with its month part. Day
 * parts do not count days. A Julian to Gregorian switch drops days (October 1582 in `japanese`, `buddhist`, `roc`), Intl's
 * `chinese` reads 4743-11-21 as day 60, and WebKit's lunisolar `gujarati` months skip and repeat day numbers, day 1
 * included. So the jump back by the day part is a guess, walked forward out of the month before or back over repeats.
 */
function monthOf(c: Calendar, day: number): [number, Parts] {
  const { month, day: d } = partsOf(c, day);
  // Capped at the longest month, 32 days in WebKit's `bangla`.
  let s = day - (Math.min(Number(d), 32) - 1) * DAY;
  let p = partsOf(c, s);
  while (p.month !== month) p = partsOf(c, (s += DAY));
  for (let q = partsOf(c, s - DAY); q.month === month; q = partsOf(c, s - DAY)) [s, p] = [s - DAY, q];
  return [s, p];
}

function calendarStart(c: Calendar, unit: CalendarUnit, day: number): number {
  for (let [s, p] = monthOf(c, day); ; ) {
    const m = Number(p.month);
    if (unit === 'month' || (unit === 'quarter' && (m - 1) % 3 === 0) || (unit === 'year' && !c.yearPart && m === 1)) return s;
    const [prev, q] = monthOf(c, s - DAY);
    if (c.yearPart && p[c.yearPart] !== q[c.yearPart]) return s;
    [s, p] = [prev, q];
  }
}

function utc(year: number, month: number, day: number): number {
  const d = new Date(0);
  d.setUTCFullYear(year, month, day);
  return d.getTime();
}

/** Inputs and results stay in [0000-12-25, 10000-01-08), so every result is a valid input. */
const MIN = utc(0, 11, 25);
const MAX = utc(10000, 0, 8);

function inRange(t: number): WallTime {
  if (!(t >= MIN && t < MAX)) throw new RangeError(`bucket time out of range: ${t}`);
  return t as WallTime;
}

function weekStartOf(options: BucketOptions | undefined): number {
  const w = options?.weekStart ?? 1;
  if (!Number.isInteger(w) || w < 0 || w > 6) throw new RangeError(`weekStart must be 0..6: ${w}`);
  return w;
}

function start(unit: BucketUnit, t: number, weekStart: number, c: Calendar | null): number {
  const day = Math.floor(t / DAY);
  if (unit === 'day') return day * DAY;
  if (unit === 'week') return (day - ((((day + 4 - weekStart) % 7) + 7) % 7)) * DAY; // 1970-01-01 is a Thursday
  if (c) return calendarStart(c, unit, day * DAY);
  const d = new Date(t);
  const m = d.getUTCMonth();
  return utc(d.getUTCFullYear(), unit === 'month' ? m : unit === 'quarter' ? m - (m % 3) : 0, 1);
}

/** Start of the `unit` cell holding `t`. A cell is half-open: [start, next start). */
export function bucketStart(unit: BucketUnit, t: WallTime, options?: BucketOptions): WallTime {
  const c = calendarFor(unit, options);
  return inRange(start(unit, inRange(t), weekStartOf(options), c));
}

/** End of the `unit` cell holding `t`, which is the next cell's start. The previous cell starts at bucketStart(unit, start - 1). */
export function bucketEnd(unit: BucketUnit, t: WallTime, options?: BucketOptions): WallTime {
  const c = calendarFor(unit, options);
  const w = weekStartOf(options);
  const longest = c && unit !== 'day' && unit !== 'week' ? LONGEST_IN_CALENDAR[unit] : LONGEST[unit];
  return inRange(start(unit, start(unit, inRange(t), w, c) + longest * DAY, w, c));
}

/** A bucket aggregate: `Aggregate<R>`, a count of distinct non-null values, or a function of the bucket's records. */
export type BucketAggregate<R> =
  | Aggregate<R>
  | { readonly key: string; readonly fn: 'countUnique'; readonly value: (record: R) => Scalar }
  | { readonly key: string; readonly fn: (records: readonly R[]) => number | null };

/** Calendar cells from the one holding `range.from` through the first edge at or after `range.to`, or consumer ranges as given. */
export type BucketBy = (BucketOptions & { readonly unit: BucketUnit; readonly range: WallRange }) | { readonly ranges: readonly WallRange[] };

export interface BucketQuery<R> {
  /** Wall-clock time a record is grouped by. Null or undefined puts it in no bucket. */
  readonly time: (record: R) => WallTime | null | undefined;
  readonly by: BucketBy;
  readonly aggregates?: readonly BucketAggregate<R>[];
}

export interface Bucket extends WallRange {
  readonly count: number;
  readonly aggregates: Aggregates;
}

export interface BucketResult {
  readonly kind: 'bucket';
  /** In `from` order, never overlapping. */
  readonly buckets: readonly Bucket[];
}

/** Checked ranges of `by`. Calendar cells stop after `limit`. */
export function rangesOf(by: BucketBy, limit = Number.POSITIVE_INFINITY): WallRange[] {
  if ('ranges' in by) {
    by.ranges.forEach((r, i) => {
      if (!(r.from < r.to)) throw new RangeError(`bucket range must have from < to: ${r.from}..${r.to}`);
      const prev = by.ranges[i - 1];
      if (prev && !(prev.to <= r.from)) throw new RangeError(`bucket ranges must ascend without overlap: ${prev.to} > ${r.from}`);
    });
    return by.ranges.map(({ from, to }) => ({ from, to }));
  }
  const { from, to } = by.range;
  if (!(from <= to)) throw new RangeError(`bucket range must have from <= to: ${from}..${to}`);
  // Options fail on the empty range too, so a range that later grows does not start throwing.
  calendarFor(by.unit, by);
  weekStartOf(by);
  const out: WallRange[] = [];
  if (from === to) return out;
  for (let s = bucketStart(by.unit, from, by); s < to && out.length < limit; ) {
    const e = bucketEnd(by.unit, s, by);
    out.push({ from: s, to: e });
    s = e;
  }
  return out;
}

/** Index of the range holding `t` in ascending, non-overlapping `ranges`, or -1. Binary search. */
export function rangeIndex(ranges: readonly WallRange[], t: number): number {
  let lo = 0;
  let hi = ranges.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ranges[mid]!.from <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && t < ranges[lo - 1]!.to ? lo - 1 : -1;
}

/** O(n log b) for n records and b buckets. Each record lands in at most one bucket; empty buckets stay. */
export function deriveBuckets<R>(records: Iterable<R>, query: BucketQuery<R>): BucketResult {
  const ranges = rangesOf(query.by);
  const members = ranges.map((): R[] => []);
  for (const r of records) {
    const t = query.time(r);
    if (t === null || t === undefined) continue;
    const i = rangeIndex(ranges, t);
    if (i >= 0) members[i]!.push(r);
  }
  const defs = query.aggregates ?? [];
  return {
    kind: 'bucket',
    buckets: ranges.map((range, i) => ({ ...range, count: members[i]!.length, aggregates: aggregate(defs, members[i]!, 0) })),
  };
}
