/**
 * Static interval index: spans sorted by `lo`, plus a segment tree of max(`hi`) over that order.
 * A query binary-searches the prefix with lo < end, then descends only into tree nodes whose
 * max(hi) >= start, so it costs O(log n + k). Shared by link indexes (row spans) and
 * resource load indexes (day spans).
 */
import type { IndexRange } from './virtual.ts';

export interface Interval<Id> {
  readonly id: Id;
  /** Inclusive bounds. */
  readonly lo: number;
  readonly hi: number;
}

export interface IntervalIndex<Id> {
  readonly size: number;
  /** Ids whose [lo, hi] intersects the half-open window [start, end), in `lo` order. */
  query(window: IndexRange): readonly Id[];
}

/** Throws RangeError for a span with lo > hi or a NaN bound. */
export function indexIntervals<Id>(spans: readonly Interval<Id>[]): IntervalIndex<Id> {
  for (const s of spans) if (!(s.lo <= s.hi)) throw new RangeError(`interval ${String(s.id)} has lo ${s.lo} > hi ${s.hi} or a NaN bound`);
  // One span, as every row of a Gantt holds: no tree, which on 100,000 rows costs more than the spans.
  if (spans.length === 1) {
    const { id, lo, hi } = spans[0] as Interval<Id>;
    return { size: 1, query: ({ start, end }) => (end <= start || !(lo < end) || hi < start ? [] : [id]) };
  }
  const sorted = [...spans].sort((a, b) => a.lo - b.lo);
  const n = sorted.length;
  let size = 1;
  while (size < n) size *= 2;
  const maxHi = new Float64Array(2 * size).fill(Number.NEGATIVE_INFINITY);
  for (let i = 0; i < n; i++) maxHi[size + i] = (sorted[i] as Interval<Id>).hi;
  for (let i = size - 1; i >= 1; i--) maxHi[i] = Math.max(maxHi[2 * i] as number, maxHi[2 * i + 1] as number);

  return {
    size: n,
    query({ start, end }) {
      if (end <= start || n === 0) return [];
      // p = number of spans with lo < end
      let lo = 0;
      let hi = n;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if ((sorted[mid] as Interval<Id>).lo < end) lo = mid + 1;
        else hi = mid;
      }
      const p = lo;
      const out: Id[] = [];
      const visit = (node: number, nodeLo: number, nodeHi: number): void => {
        if (nodeLo >= p || (maxHi[node] as number) < start) return;
        if (node >= size) {
          out.push((sorted[nodeLo] as Interval<Id>).id);
          return;
        }
        const mid = (nodeLo + nodeHi) >>> 1;
        visit(2 * node, nodeLo, mid);
        visit(2 * node + 1, mid, nodeHi);
      };
      visit(1, 0, size);
      return out;
    },
  };
}
