import { bucketEnd, bucketStart, type BucketOptions, type BucketUnit } from '@flowact/data';
import type { WallRange, WallTime } from '@flowact/recurrence';
import type { Tick } from './axis.ts';
import type { Range } from './parts/slider.ts';

// Views and extents are wall times in ms, or any values a caller maps onto a grid of the same 60,000 steps: the plot maps
// a band axis's categories one step each, so its views snap to whole categories.

const MINUTE = 60_000;
const minutes = (t: number): number => Math.round(t / MINUTE) * MINUTE;

/** `[from, from + span)` on whole minutes, moved into `extent`, which is at least `span` wide. */
function fit<T extends Range>(from: number, span: number, extent: Range): T {
  const f = Math.max(extent.from, Math.min(minutes(from), extent.to - span));
  return { from: f, to: f + span } as T;
}

/**
 * `view` scaled by `factor` around `at`, which keeps its place on the axis: below 1 zooms in. The result is no narrower
 * than `min` ms, lies in `extent`, and spans whole minutes; null when it would cover `extent`, which is no zoom. Factor 1
 * moves a view back into a new extent.
 */
export function zoomView<T extends Range>(view: T, extent: Range, factor: number, at: number, min: number): T | null {
  const whole = extent.to - extent.from;
  const span = Math.max(minutes(Math.max(min, (view.to - view.from) * factor)), MINUTE);
  if (span >= whole) return null;
  return fit<T>(at - ((at - view.from) * span) / (view.to - view.from), span, extent);
}

/** `view` moved by `by` ms, on whole minutes, stopping at the edges of `extent`. */
export function panView<T extends Range>(view: T, extent: Range, by: number): T {
  return fit<T>(view.from + by, view.to - view.from, extent);
}

/** `view` with one edge moved to `at`, at least `min` ms from the other edge and inside `extent`; null when it covers `extent`. */
export function edgeView<T extends Range>(view: T, extent: Range, edge: 'from' | 'to', at: number, min: number): T | null {
  const next =
    edge === 'from'
      ? { from: Math.max(extent.from, Math.min(minutes(at), view.to - min)), to: view.to }
      : { from: view.from, to: Math.min(extent.to, Math.max(minutes(at), view.from + min)) };
  return next.from <= extent.from && next.to >= extent.to ? null : (next as T);
}

/** The half-open range from the start of the cell holding the earlier of `a` and `b` to the end of the cell holding the later. */
export function brushRange<V extends number, T extends Range>(a: V, b: V, cell: (t: V) => T): T {
  return { from: cell(Math.min(a, b) as V).from, to: cell(Math.max(a, b) as V).to } as T;
}

/** The bucket of `unit` holding a wall time, as change data draws it. */
export const bucketCell =
  (unit: BucketUnit, options: BucketOptions) =>
  (t: WallTime): WallRange => ({ from: bucketStart(unit, t, options), to: bucketEnd(unit, t, options) });

/** The tick cell holding a wall time; `ticks` must cover it, as an axis's minor ticks cover the axis. */
export const tickCell =
  (ticks: readonly Tick[]) =>
  (t: WallTime): WallRange => {
    const tick = ticks.find((c) => c.start <= t && t < c.end)!;
    return { from: tick.start, to: tick.end };
  };
