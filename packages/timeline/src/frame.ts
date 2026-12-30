import type { Minute } from '@flowact/scheduling';
import { indexIntervals, itemStart, type Axis, type IndexRange, type IntervalIndex } from '@flowact/virtual';
import { spanX, timeAt, type TimeScale } from './scale.ts';

/** How the timeline reads the user's records. `end` is exclusive; `end === start` is a milestone. */
export interface ItemAccess<T, Id> {
  id(item: T): Id;
  start(item: T): Minute;
  end(item: T): Minute;
  /** Row index on the row axis, or -1 when the item has no visible row (filtered, collapsed). */
  row(item: T): number;
}

export interface Bar<T, Id> {
  readonly id: Id;
  readonly item: T;
  readonly row: number;
  /** Left edge: the start in `ltr`, the end in `rtl`. */
  readonly x: number;
  /** 0 for a milestone. */
  readonly width: number;
  /** Top and height of the row, from the row axis. */
  readonly y: number;
  readonly height: number;
}

/** Items per row, each row an interval index over time. Build once per data change, query per frame. */
export interface ItemIndex<T, Id> {
  readonly access: ItemAccess<T, Id>;
  readonly rows: ReadonlyMap<number, IntervalIndex<T>>;
}

export function indexItems<T, Id>(items: Iterable<T>, access: ItemAccess<T, Id>): ItemIndex<T, Id> {
  const byRow = new Map<number, { id: T; lo: number; hi: number }[]>();
  for (const item of items) {
    const row = access.row(item);
    if (row < 0) continue;
    const start = access.start(item);
    const end = access.end(item);
    if (end < start) throw new RangeError(`item ${String(access.id(item))} ends before it starts`);
    let list = byRow.get(row);
    if (!list) byRow.set(row, (list = []));
    // Inclusive minute bounds: [start, end) covers minutes start..end-1; a milestone covers its own minute.
    list.push({ id: item, lo: start, hi: Math.max(end - 1, start) });
  }
  const rows = new Map<number, IntervalIndex<T>>();
  for (const [row, spans] of byRow) rows.set(row, indexIntervals(spans));
  return { access, rows };
}

/**
 * Whether a bar is in the window: a bar with width meets `[left, right)`, a milestone (width 0) lies in `[left, right]`.
 * The point test is closed at both ends so it mirrors with the scale: a point on the scale's right edge (the end in
 * `ltr`, the start in `rtl`) is in a window that reaches it.
 */
export function barVisible(x: number, width: number, left: number, right: number): boolean {
  return width === 0 ? x >= left && x <= right : x < right && x + width > left;
}

export interface Viewport {
  /** Visible rows, usually a ScrollAxis window with overscan. */
  readonly rows: IndexRange;
  /** Visible pixels on the time axis: half-open for bars, closed for milestones (`barVisible`). */
  readonly left: number;
  readonly right: number;
}

/** Bars of the items in `viewport.rows` whose pixel span meets the window (`barVisible`), row by row, each row in start order. */
export function barsInView<T, Id>(index: ItemIndex<T, Id>, scale: TimeScale, rowAxis: Axis, viewport: Viewport): Bar<T, Id>[] {
  const { access } = index;
  const out: Bar<T, Id>[] = [];
  if (!(viewport.right > viewport.left)) return out;
  // One minute of slack on each side; the pixel test below decides.
  const [a, b] = [timeAt(scale, viewport.left), timeAt(scale, viewport.right)];
  const window = { start: Math.min(a, b) - 1, end: Math.max(a, b) + 2 };
  const end = Math.min(viewport.rows.end, rowAxis.count);
  for (let row = Math.max(viewport.rows.start, 0); row < end; row++) {
    const rowIndex = index.rows.get(row);
    if (!rowIndex) continue;
    let y = Number.NaN;
    let height = 0;
    for (const item of rowIndex.query(window)) {
      const { x, width } = spanX(scale, access.start(item), access.end(item));
      if (!barVisible(x, width, viewport.left, viewport.right)) continue;
      if (Number.isNaN(y)) {
        y = itemStart(rowAxis, row);
        height = itemStart(rowAxis, row + 1) - y;
      }
      out.push({ id: access.id(item), item, row, x, width, y, height });
    }
  }
  return out;
}
