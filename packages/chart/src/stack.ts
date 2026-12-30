import { bucketEnd, bucketStart, deriveBuckets, type BucketOptions, type BucketUnit, type FieldChange, type Id } from '@flowact/data';
import { toWall, type WallRange, type WallTime } from '@flowact/recurrence';

/**
 * A change list drawn per series: in each bucket, how many records hold each value of `field` at the bucket's end, or
 * the sum of their `amount`. Values are opaque: `series` names the series a value counts in, and `order` orders them.
 */
export interface ChangeData {
  readonly kind: 'changes';
  /** In `at` order, as `@flowact/data` gives them. Changes of other fields are skipped. */
  readonly changes: readonly FieldChange[];
  /** The `FieldChange.field` counted. */
  readonly field: string;
  /** Bucket size: calendar cells on the wall clock in the chart's `zone`, with its `weekStart` and `calendarSystem`. Default `'day'`. */
  readonly unit?: BucketUnit;
  /** The series a value counts in, or null for none. Default: a string is its own series and other values count in none. */
  readonly series?: (value: unknown) => string | null;
  /** Series from the top of the stack and the legend down. A series not listed goes below them, in the order the list first meets it. */
  readonly order?: readonly string[];
  /**
   * What is drawn, and so what is read. `'area'` stacks the series as flat bands over each bucket, at the bucket's end.
   * `'line'` draws each series on its own: a point at each bucket edge, from the first bucket's start to the last one's
   * end, joined by straight segments. `'bar'` stacks one bar per bucket of the changes in it that move a record into
   * each series (`Stack.entered`), such as completions. Default `'area'`.
   */
  readonly shape?: 'area' | 'line' | 'bar';
  /** What each record of `field` adds to its series, a finite number of at least 0, read once per record. Default 1, a count. */
  readonly amount?: (id: Id) => number;
  /**
   * The range the buckets cover, such as a timebox, on the wall clock in the chart's `zone`. A pressed range button
   * replaces it. Default: from the first change of `field` to the last.
   */
  readonly range?: WallRange;
}

/** The sums a change list draws. */
export interface Stack {
  /** Calendar cells in order, each whole even where it passes the range. */
  readonly buckets: readonly WallRange[];
  /** Top of the stack first. */
  readonly series: readonly string[];
  /** `start[s]`: the sum of `series[s]` at the start of `buckets[0]`, which is the end of the bucket before it. */
  readonly start: readonly number[];
  /** `counts[i][s]`: the sum of `amount` (a count without it) over the records whose value at the end of `buckets[i]` counts in `series[s]`. */
  readonly counts: readonly (readonly number[])[];
  /**
   * `entered[i][s]`: the sum of `amount` over the changes in `buckets[i]` that move a record into `series[s]` from
   * outside it: from another series, from a value in none, or from not existing.
   */
  readonly entered: readonly (readonly number[])[];
}

const ownString = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const UNITS: ReadonlySet<string> = new Set<BucketUnit>(['day', 'week', 'month', 'quarter', 'year']);

/**
 * Each bucket is a band column, a bar or a line point; past this a change chart is a data mistake (day buckets over
 * centuries), not a picture. The chart performance page draws 100,000 day buckets within its budget.
 */
export const MAX_BUCKETS = 100_000;

/** The cells of `data.unit` over `range`, or null past `MAX_BUCKETS`, found without making more than that many. */
export function cellsOf(data: ChangeData, options: BucketOptions, range: WallRange): WallRange[] | null {
  const unit = data.unit ?? 'day';
  const out: WallRange[] = [];
  for (let s = bucketStart(unit, range.from, options); s < range.to; s = out.at(-1)!.to) {
    if (out.length === MAX_BUCKETS) return null;
    out.push({ from: s, to: bucketEnd(unit, s, options) });
  }
  return out;
}

/** Throws RangeError for a unit that is not a `BucketUnit` or that `options` has no cells of (`quarter` in `hebrew`), whatever the changes. */
export function checkUnit(data: ChangeData, options: BucketOptions): void {
  if (data.unit !== undefined && !UNITS.has(data.unit)) throw new RangeError(`unknown unit: ${String(data.unit)}`);
  deriveBuckets([], { time: () => null, by: { ...options, unit: data.unit ?? 'day', range: { from: 0 as WallTime, to: 0 as WallTime } } });
}

/**
 * The stack of `data` on the wall clock in `zone`: buckets over `range`, else `data.range`, else over the changes of
 * `field`; undefined when there are none. A record's value at a bucket's end is its value at the bucket's last ms (the
 * history read rule): the `after` of its last change before the end, or before its
 * first change the `before` of that change. A change at the end itself is in the next bucket, as `deriveBuckets` places
 * it. With neither (its first change has no `before`, or its last one before the end removed it) it counts in no
 * series. `start` reads the first bucket's start the same way. Sums are kept as records move, so an amount with a
 * decimal fraction can leave float rounding in a sum, but a series no record holds is exactly 0. Throws RangeError for
 * an `at` that buckets cannot hold (not a time, or outside years 1 to 9999), an `amount` that is not a finite number
 * of at least 0, or more than `MAX_BUCKETS` buckets. `data.range` must have from < to, as `createChart` checks.
 *
 * Changes apply in list order, and a bucket ends at the first change whose wall clock is at or after its end, so a later
 * change never counts before an earlier one. Two changes in a repeated DST hour share a wall clock, fall in one bucket,
 * and the later gives the value. Where tz data turns the clock back across 00:00 (00:01 fall-backs in Atlantic Canada
 * until 2010), a change in the repeated hour after one in the minute past 00:00 counts in the next day.
 */
export function stackOf(data: ChangeData, zone: string, options: BucketOptions, range?: WallRange): Stack | undefined {
  const changes = data.changes.filter((c) => c.field === data.field);
  if (changes.length === 0) return undefined;
  const walls = changes.map((c) => toWall(c.at, zone));
  let first = Infinity;
  let last = -Infinity;
  for (const w of walls) {
    first = Math.min(first, w);
    last = Math.max(last, w);
  }
  const over = range ?? data.range ?? { from: first as WallTime, to: (last + 1) as WallTime };
  const buckets = cellsOf(data, options, over);
  if (!buckets) throw new RangeError(`${data.unit ?? 'day'} buckets over ${over.from}..${over.to} are more than ${MAX_BUCKETS}`);

  // Read for every record up front, so a redraw over another range never meets an amount the first draw did not check.
  const amountOf = data.amount ?? (() => 1);
  const amounts = new Map<Id, number>();
  for (const { id } of changes) {
    if (amounts.has(id)) continue;
    const n = amountOf(id);
    if (!(Number.isFinite(n) && n >= 0)) throw new RangeError(`amount must be a finite number of at least 0: ${String(id)} has ${n}`);
    amounts.set(id, n);
  }

  const seriesOf = data.series ?? ownString;
  const series = [...new Set(data.order)];
  const index = new Map(series.map((s, i) => [s, i]));
  /** The series index of a value, null when it counts in none, undefined when the record does not exist. */
  const slot = (value: unknown): number | null | undefined => {
    if (value === undefined) return undefined;
    const s = seriesOf(value);
    if (s === null) return null;
    let i = index.get(s);
    if (i === undefined) index.set(s, (i = series.push(s) - 1));
    return i;
  };
  // Every series is met, in list order, before any count, so a range never changes which series there are.
  const before: (number | null | undefined)[] = [];
  const after: (number | null | undefined)[] = [];
  for (const c of changes) {
    before.push(slot(c.before));
    after.push(slot(c.after));
  }

  const held = new Map<Id, number | null>();
  const sums = series.map(() => 0);
  /** Entries since the last edge read. */
  let flow = series.map(() => 0);
  /** Records in each series: a sum whose series empties is set to 0, not left with the rounding of its adds and subtracts. */
  const members = series.map(() => 0);
  const hold = (id: Id, s: number | null | undefined): void => {
    const was = held.get(id);
    if (was != null) sums[was] = --members[was]! === 0 ? 0 : sums[was]! - amounts.get(id)!;
    if (s === undefined) held.delete(id);
    else held.set(id, s);
    if (s != null) {
      members[s]!++;
      sums[s]! += amounts.get(id)!;
    }
  };
  const seen = new Set<Id>();
  changes.forEach((c, i) => {
    if (seen.has(c.id)) return;
    seen.add(c.id);
    if (before[i] !== undefined) hold(c.id, before[i]);
  });
  let next = 0;
  /** The sums at `edge` and the entries since the edge before it. */
  const at = (edge: WallTime): readonly [number[], number[]] => {
    for (; next < changes.length && walls[next]! < edge; next++) {
      const { id } = changes[next]!;
      const s = after[next];
      if (s != null && held.get(id) !== s) flow[s]! += amounts.get(id)!;
      hold(id, s);
    }
    const entered = flow;
    flow = series.map(() => 0);
    return [[...sums], entered];
  };
  const [start] = at(buckets[0]!.from);
  const ends = buckets.map(({ to }) => at(to));
  return { buckets, series, start, counts: ends.map(([c]) => c), entered: ends.map(([, e]) => e) };
}
