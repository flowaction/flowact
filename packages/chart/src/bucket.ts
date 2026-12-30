import type { BucketResult } from '@flowact/data';
import type { WallRange } from '@flowact/recurrence';

/**
 * Buckets computed elsewhere, such as a server's `loadComputed` answer, drawn as they are: a bar per bucket of its
 * `count` or of one of its `aggregates`. The chart computes nothing from records for it. Bucket edges are wall times
 * in the chart's `zone`, so ask for them with the chart's `zone`, `weekStart` and `calendarSystem`.
 */
export interface BucketData extends BucketResult {
  /** The key in each bucket's `aggregates` drawn. A bucket without it, or with null there, has no value. Default: `count`. */
  readonly aggregate?: string;
}

/** The buckets' ranges and values, read once. */
export interface Bars {
  readonly buckets: readonly WallRange[];
  /** `values[i]`: what `buckets[i]` draws, null for none. */
  readonly values: readonly (number | null)[];
}

/**
 * Throws RangeError for buckets out of `from` order or overlapping, or a value that is not null or a finite number of
 * at least 0. Each bucket must also have from < to and lie in years 1 to 9999, as `createChart` checks.
 */
export function barsOf(d: BucketData): Bars {
  const buckets: WallRange[] = [];
  const values: (number | null)[] = [];
  for (const b of d.buckets) {
    const prev = buckets.at(-1);
    if (prev && b.from < prev.to) throw new RangeError(`buckets must be in from order without overlap: ${b.from} is before ${prev.to}`);
    const v = d.aggregate === undefined ? b.count : Object.hasOwn(b.aggregates, d.aggregate) ? (b.aggregates[d.aggregate] ?? null) : null;
    if (v !== null && !(Number.isFinite(v) && v >= 0)) throw new RangeError(`bucket values must be null or finite numbers of at least 0: ${b.from} has ${v}`);
    buckets.push({ from: b.from, to: b.to });
    values.push(v);
  }
  return { buckets, values };
}
