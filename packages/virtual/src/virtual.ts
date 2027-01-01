/**
 * Virtualization window math, one dimension at a time. Pure, DOM-free. The same Axis
 * serves grid rows, grid columns, kanban card lists, and timeline days.
 */

export type Axis =
  /** Fast path: offset = index * size. Grid and Gantt rows. */
  | { readonly kind: 'fixed'; readonly count: number; readonly size: number }
  /**
   * offsets[i] is the start of item i; offsets[count] is the extent. Kanban cards, variable-height rows.
   * Limit: O(n) suffix rebuild on resize; a Fenwick tree if measured resize rates make it hot.
   */
  | { readonly kind: 'measured'; readonly count: number; readonly offsets: Float64Array };

/** Half-open [start, end). */
export interface IndexRange {
  readonly start: number;
  readonly end: number;
}

/** One wheel step in the scroll test. Overscan at least this deep means no blank frame between renders. */
export const ROW_OVERSCAN_PX = 400;
/**
 * The longest an element may be along one axis and still lay out. Measured 2026-12-25 on macOS 15 by growing a
 * canvas until the last row stopped landing where it belongs: Chromium 159 and WebKit 26 stop at 33,554,428 px,
 * Firefox 146 at 17,895,688 px. Firefox also stops keeping a sticky element in place at half of that, 8,947,848 px,
 * where a header or a grid the page scrolls would leave the screen (measured 2027-01-01). One value under them all, so
 * a view scrolls the same in every browser. At a 32 px row that is 262,144 rows.
 */
export const MAX_EXTENT_PX = 8_388_608;
/** Horizontal scroll is rarer and cells are wider; keep the DOM cell count down. */
export const COLUMN_OVERSCAN_PX = 150;

const isCount = (n: number): boolean => Number.isInteger(n) && n >= 0;
const isSize = (n: number): boolean => Number.isFinite(n) && n >= 0;

export function fixedAxis(count: number, size: number): Axis {
  if (!isCount(count)) throw new RangeError(`count must be a non-negative integer, got ${count}`);
  if (!isSize(size) || size === 0) throw new RangeError(`size must be a positive finite number, got ${size}`);
  return { kind: 'fixed', count, size };
}

export function measuredAxis(sizes: ArrayLike<number>): Axis {
  const count = sizes.length;
  const offsets = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    const s = sizes[i] as number;
    if (!isSize(s)) throw new RangeError(`size at ${i} must be a non-negative finite number, got ${s}`);
    offsets[i + 1] = (offsets[i] as number) + s;
  }
  return { kind: 'measured', count, offsets };
}

function checkIndex(axis: Axis, index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= axis.count) throw new RangeError(`index ${index} is outside [0, ${axis.count})`);
}

/** Returns a new axis. A fixed axis becomes measured on its first differing size. The input is not modified. */
export function resizeItem(axis: Axis, index: number, size: number): Axis {
  checkIndex(axis, index);
  if (!isSize(size)) throw new RangeError(`size must be a non-negative finite number, got ${size}`);
  if (axis.kind === 'fixed') {
    if (size === axis.size) return axis;
    const offsets = new Float64Array(axis.count + 1);
    for (let i = 1; i <= axis.count; i++) offsets[i] = i * axis.size + (i > index ? size - axis.size : 0);
    return { kind: 'measured', count: axis.count, offsets };
  }
  const delta = size - ((axis.offsets[index + 1] as number) - (axis.offsets[index] as number));
  if (delta === 0) return axis;
  const offsets = axis.offsets.slice();
  for (let i = index + 1; i <= axis.count; i++) offsets[i] = (offsets[i] as number) + delta;
  return { kind: 'measured', count: axis.count, offsets };
}

export function axisExtent(axis: Axis): number {
  return axis.kind === 'fixed' ? axis.count * axis.size : (axis.offsets[axis.count] as number);
}

/** Start of item `index`; `itemStart(axis, count)` is the extent. */
export function itemStart(axis: Axis, index: number): number {
  if (!Number.isInteger(index) || index < 0 || index > axis.count) throw new RangeError(`index ${index} is outside [0, ${axis.count}]`);
  return axis.kind === 'fixed' ? index * axis.size : (axis.offsets[index] as number);
}

/** First i in [lo, hi) with offsets[i] > px, or hi. */
function upperBound(offsets: Float64Array, px: number, lo: number, hi: number): number {
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((offsets[mid] as number) > px) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** First i in [lo, hi) with offsets[i] >= px, or hi. */
function lowerBound(offsets: Float64Array, px: number, lo: number, hi: number): number {
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((offsets[mid] as number) >= px) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

const clampIndex = (i: number, count: number): number => Math.min(Math.max(i, 0), Math.max(count - 1, 0));

/** Index of the item containing px, clamped to [0, count - 1]. Returns 0 for an empty axis. Zero-size items are never returned for an interior px. */
export function itemAt(axis: Axis, px: number): number {
  if (axis.count === 0) return 0;
  if (axis.kind === 'fixed') return clampIndex(Math.floor(px / axis.size), axis.count);
  return clampIndex(upperBound(axis.offsets, px, 0, axis.count + 1) - 1, axis.count);
}

/** Items intersecting [scroll - overscan, scroll + viewport + overscan). Internal to ScrollAxis. */
export function windowOf(axis: Axis, scroll: number, viewport: number, overscanPx: number): IndexRange {
  if (axis.count === 0) return { start: 0, end: 0 };
  const extent = axisExtent(axis);
  const lo = Math.min(Math.max(0, scroll - overscanPx), extent);
  const hi = Math.min(extent, Math.max(0, scroll + viewport + overscanPx));
  const start = itemAt(axis, lo);
  if (hi <= lo) return { start, end: start };
  // end = number of items whose start is < hi
  const end = axis.kind === 'fixed' ? Math.min(axis.count, Math.ceil(hi / axis.size)) : lowerBound(axis.offsets, hi, 0, axis.count);
  return { start, end };
}

/**
 * Mount order for a window plus items that must stay mounted outside it: the focused cell's
 * row (roving tabindex) and the row an editor is open on. Sorted, deduplicated.
 */
export function mountIndices(range: IndexRange, keep: readonly number[]): readonly number[] {
  const out: number[] = [];
  for (let i = range.start; i < range.end; i++) out.push(i);
  const extra = keep.filter((k) => Number.isInteger(k) && k >= 0 && (k < range.start || k >= range.end));
  if (!extra.length) return out;
  return [...new Set([...out, ...extra])].sort((a, b) => a - b);
}

/**
 * One scrolling dimension with a single owner: the binding of the element that scrolls.
 * Panes that scroll together share one ScrollAxis (Gantt grid and timeline share rows).
 */
export interface ScrollAxis {
  readonly axis: Axis;
  readonly scroll: number;
  readonly viewport: number;
  range(): IndexRange;
  setAxis(axis: Axis): void;
  /** Throws RangeError on NaN. Out-of-range values clamp to the axis. */
  setScroll(px: number): void;
  /** Throws RangeError on NaN. Negative values count as 0. */
  setViewport(px: number): void;
  /**
   * Fires only when range() changes, not on every pixel. Native scrolling moves the
   * absolutely positioned items; React renders only when items enter or leave.
   * setAxis with a different axis also fires, because item positions may move inside an unchanged range.
   */
  subscribe(listener: () => void): () => void;
}

export function createScrollAxis(axis: Axis, overscanPx: number): ScrollAxis {
  if (!isSize(overscanPx)) throw new RangeError(`overscanPx must be a non-negative finite number, got ${overscanPx}`);
  let current = axis;
  let scroll = 0;
  let viewport = 0;
  let range = windowOf(current, scroll, viewport, overscanPx);
  const listeners = new Set<() => void>();
  const notify = (): void => {
    for (const l of [...listeners]) l();
  };
  const recompute = (force: boolean): void => {
    const next = windowOf(current, scroll, viewport, overscanPx);
    const changed = next.start !== range.start || next.end !== range.end;
    if (changed) range = next;
    if (changed || force) notify();
  };
  return {
    get axis() { return current; },
    get scroll() { return scroll; },
    get viewport() { return viewport; },
    range: () => range,
    setAxis(next) {
      if (next === current) return;
      current = next;
      recompute(true);
    },
    setScroll(px) {
      if (Number.isNaN(px)) throw new RangeError('scroll must be a number, got NaN');
      if (px === scroll) return;
      scroll = px;
      recompute(false);
    },
    setViewport(px) {
      if (Number.isNaN(px)) throw new RangeError('viewport must be a number, got NaN');
      if (px === viewport) return;
      viewport = Math.max(0, px);
      recompute(false);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/**
 * A step of the element's scroll position past this is a drag of the scrollbar, not a wheel step, a flick, a key or
 * a click on the track. Past the cap one pixel of the bar's travel stands for thousands of content px, while those
 * four never move the element by more than a viewport or two. Under the cap the two readings agree, so the number
 * never decides anything there.
 */
const DRAG_PX = MAX_EXTENT_PX / 512;

/**
 * Places a content length a browser will not lay out inside an element it will. The canvas gets `extent`, items go
 * at their own position less `offset`, and the element's scroll position is `element`.
 *
 * Under `MAX_EXTENT_PX` it is the identity: `offset` is 0, `element` is whatever the element read, and nothing is
 * ever written back, so a view that fits behaves exactly as it did without one. Over it the canvas holds a window of the content, which `offset`
 * slides. A step of the element's scroll position moves the content by that same step, so a wheel step, a flick and
 * a key move the rows they move under the cap; the window slides only when the bar would otherwise stand more than
 * a hundredth of its travel from where the content is, and the content does not move when it does. A drag of the
 * bar is read for what it is and lands where the bar points, exactly at the ends.
 *
 * Same scheme as SlickGrid's pages, written as one continuous map instead of a hundred steps.
 * Source: https://github.com/mleibman/SlickGrid/blob/master/slick.grid.js (MIT)
 */
export interface ScrollCap {
  /** Length to give the scrolling canvas: the content length, or `MAX_EXTENT_PX` when the content is longer. */
  readonly extent: number;
  /** Content position at the element's scroll 0. Items go at `itemStart(axis, i) - offset`. Zero under the cap. */
  readonly offset: number;
  /** Content position at the near edge of the scrollport. */
  readonly position: number;
  /** What the element's scroll position should be. Write it to the element whenever the element has another value. */
  readonly element: number;
  /** A new content length, or a new viewport. A negative viewport counts as 0. */
  resize(extent: number, viewport: number): void;
  /**
   * The element scrolled itself: a wheel step, a flick, a key, a click on the track, or a drag of the bar. Under
   * the cap the value is taken as it stands, so `element` equals it and the caller never writes one back; a
   * position past an end, as Safari gives while it bounces, is left alone. Do not call this for an element that
   * is not laid out: a hidden one reads 0 and the place it is to come back to would be lost.
   */
  read(scrollTop: number): void;
  /** Goes to content position `y`. Out-of-range values clamp. */
  go(y: number): void;
}

/**
 * `maxExtent` is the longest the canvas may be, `MAX_EXTENT_PX` by default. `Infinity` leaves the cap off, for a
 * view that puts a pane of its own beside this one and places the same items in it: both panes would have to slide
 * their items by the same offset, and until they both do they agree only with the cap off.
 */
export function createScrollCap(maxExtent: number = MAX_EXTENT_PX): ScrollCap {
  if (!(maxExtent > 0)) throw new RangeError(`maxExtent must be a positive number, got ${maxExtent}`);
  let content = 0;
  let viewport = 0;
  let position = 0;
  let element = 0;
  let offset = 0;
  const maxContent = (): number => Math.max(0, content - viewport);
  const maxElement = (): number => Math.max(0, Math.min(content, maxExtent) - viewport);
  /** Under the cap the element is the truth and is taken as it stands: no clamp, so a bounce past an end stays. */
  const keep = (y: number): void => {
    position = element = y;
    offset = 0;
  };
  const place = (y: number, stepped = false): void => {
    if (content <= maxExtent) return keep(Math.min(Math.max(y, 0), maxContent()));
    const c = Math.min(Math.max(y, 0), maxContent());
    const me = maxElement();
    const mc = maxContent();
    /** Where the bar belongs for `c`: the short travel laid over the long one. */
    const bar = mc <= 0 ? 0 : (c * me) / mc;
    // Near an end a wheel gets the whole way that is left, or each turn would take it a smaller part of the way.
    const to = stepped ? Math.max(Math.min(bar, me - Math.min(mc - c, me / 200)), Math.min(c, me / 200)) : bar;
    const e = c - offset;
    // The window slides at the two ends, where the bar must stand exactly, when the bar has no travel left, and
    // when it would otherwise stand more than a hundredth of that travel from the content. Between those the
    // content and the bar move by the same amount and no item moves on the canvas.
    if (e <= 0 || e >= me || c === 0 || c === mc || Math.abs(bar - e) > me / 100) offset = c - Math.min(Math.max(Math.round(to), 0), me);
    position = c;
    element = c - offset;
  };
  return {
    get extent() {
      return Math.min(content, maxExtent);
    },
    get offset() {
      return offset;
    },
    get position() {
      return position;
    },
    get element() {
      return element;
    },
    resize(nextExtent, nextViewport) {
      if (!Number.isFinite(nextExtent) || nextExtent < 0) throw new RangeError(`extent must be a non-negative finite number, got ${nextExtent}`);
      if (!Number.isFinite(nextViewport)) throw new RangeError(`viewport must be a finite number, got ${nextViewport}`);
      content = nextExtent;
      viewport = Math.max(0, nextViewport);
      // Under the cap the element clamps itself and tells us by a scroll event; pulling the position in here would
      // move a view that only changed size, and would lose the place of one measured while it was hidden.
      // Content that just came back under the cap is the exception: the element stands `offset` short of the position.
      if (content <= maxExtent && offset === 0) keep(position);
      else place(position);
    },
    read(scrollTop) {
      if (Number.isNaN(scrollTop)) throw new RangeError('scrollTop must be a number, got NaN');
      if (scrollTop === element) return;
      if (content <= maxExtent) return keep(scrollTop);
      const step = scrollTop - element;
      const me = maxElement();
      const stepped = Math.abs(step) <= DRAG_PX;
      place(stepped ? position + step : me <= 0 ? 0 : (scrollTop * maxContent()) / me, stepped);
    },
    go(y) {
      if (Number.isNaN(y)) throw new RangeError('position must be a number, got NaN');
      place(y);
    },
  };
}

export interface CellFocus {
  readonly row: number;
  readonly col: number;
}

export type NavKey =
  | 'ArrowUp'
  | 'ArrowDown'
  | 'ArrowLeft'
  | 'ArrowRight'
  | 'Home'
  | 'End'
  | 'PageUp'
  | 'PageDown'
  | 'CtrlHome'
  | 'CtrlEnd';

/** APG grid keyboard model as a pure step. Grid, treegrid, and the Gantt task grid share it. Edges clamp; they do not wrap. */
export function moveFocus(focus: CellFocus, key: NavKey, dims: { readonly rows: number; readonly cols: number; readonly pageRows: number }): CellFocus {
  if (dims.rows <= 0 || dims.cols <= 0) return focus;
  const lastRow = dims.rows - 1;
  const lastCol = dims.cols - 1;
  const page = Math.max(1, dims.pageRows);
  const at = (row: number, col: number): CellFocus => ({ row: Math.min(Math.max(row, 0), lastRow), col: Math.min(Math.max(col, 0), lastCol) });
  const { row, col } = focus;
  switch (key) {
    case 'ArrowUp': return at(row - 1, col);
    case 'ArrowDown': return at(row + 1, col);
    case 'ArrowLeft': return at(row, col - 1);
    case 'ArrowRight': return at(row, col + 1);
    case 'Home': return at(row, 0);
    case 'End': return at(row, lastCol);
    case 'PageUp': return at(row - page, col);
    case 'PageDown': return at(row + page, col);
    case 'CtrlHome': return at(0, 0);
    case 'CtrlEnd': return at(lastRow, lastCol);
  }
}
