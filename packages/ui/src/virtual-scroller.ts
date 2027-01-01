// VirtualScroller: thousands of rows of any height with only those in view in the page. The window arithmetic is
// @flowact/virtual's, the one the grid and the Gantt scroll with. The list of @flowact/dom takes one height for
// every row, so what is here measures rows. Each framework package draws the rows itself, so they stay in its tree.
import { activeIn } from '@flowact/dom/internal';
import { axisExtent, createScrollAxis, itemStart, measuredAxis, mountIndices, ROW_OVERSCAN_PX } from '@flowact/virtual';
import { adoptWith } from './style.ts';
import type { Attrs } from './types.ts';

export type ScrollAlign = 'auto' | 'start' | 'center' | 'end';

/** What an app moves a VirtualScroller with, made by `createVirtualController` and handed over as `controller`. */
export interface VirtualController {
  /** `auto`, the default, moves the least that shows the row. Row heights not seen yet are estimates, so it corrects itself as they are measured. */
  scrollToIndex(index: number, options?: { align?: ScrollAlign }): void;
  /** The rows in view, `end` left out. Null before it is mounted. */
  readonly range: { readonly start: number; readonly end: number } | null;
}

/** `T` is the app's own row. */
export interface VirtualScrollerProps<T> {
  items: readonly T[];
  /** The accessible name. The scroller is a list and takes the Tab key, so the keyboard can scroll it. */
  label: string;
  /** What a row is known by when `items` change, so its height moves with it, and the rows in view stay when others come in above. The index unless said. */
  itemKey?: (item: T, index: number) => string | number;
  /** The height in px a row counts for until it is measured: one number, or one per row. 36 unless said. */
  estimate?: number | ((item: T, index: number) => number);
  /** Px between the rows. */
  gap?: number;
  /** Px drawn above and below what is in view. Read once, as it mounts. */
  overscan?: number;
  /** Height in px. Without one CSS sets it, 320px unless the app's own says otherwise. */
  height?: number;
  /** The row it opens on. */
  initialIndex?: number;
  /** Runs when the last row comes near, for a list that loads as it goes: once, and again after other items came, told by `itemKey`, or the reader went away from the end and back. */
  onEndReached?: () => void;
  /** The rows in view changed. */
  onRangeChange?: (range: { start: number; end: number }) => void;
  controller?: VirtualController;
}
export const VIRTUAL_PROPS = ['items', 'label', 'itemKey', 'estimate', 'gap', 'overscan', 'height', 'initialIndex', 'onEndReached', 'onRangeChange', 'controller'] as const;

export const VIRTUAL_CLASS = { root: 'fs-virtual', canvas: 'fs-virtual-canvas', row: 'fs-virtual-row' } as const;

const CSS =
  // No weight, so any class of the app sets another height.
  ':where(.fs-virtual){height:320px}.fs-virtual{position:relative;box-sizing:border-box;width:100%;overflow:auto;overflow-anchor:none;contain:content;outline:none}.fs-virtual:focus-visible{outline:2px solid var(--fs-ring);outline-offset:-2px}' +
    // The height a row's own margins make is part of it.
    '.fs-virtual-canvas{position:relative}.fs-virtual-row{display:flow-root}.fs-virtual-canvas.is-placed > .fs-virtual-row{position:absolute;inset-block-start:0;inset-inline:0}';
const adopt = /* @__PURE__ */ adoptWith(CSS);

const ESTIMATE = 36;
/** What is drawn before there is a height to go by, on a server and in the first frame. */
export const firstRows = (count: number): readonly number[] => Array.from({ length: Math.min(count, 12) }, (_, index) => index);
export const rowKey = <T>(props: Pick<VirtualScrollerProps<T>, 'items' | 'itemKey'>, index: number): string | number => props.itemKey?.(props.items[index] as T, index) ?? index;
export const rowAttrs = (index: number, count: number): Attrs => ({ role: 'listitem', 'data-index': String(index), 'aria-posinset': String(index + 1), 'aria-setsize': String(count) });
export const virtualAttrs = (label: string): Attrs => ({ role: 'list', 'aria-label': label, tabindex: '0' });

type Scroll = VirtualController['scrollToIndex'];
interface Bound {
  scroll?: Scroll | undefined;
  range(): { start: number; end: number };
}
const bound = new WeakMap<VirtualController, Bound>();
const waiting = new WeakMap<VirtualController, Parameters<Scroll>>();
export function createVirtualController(): VirtualController {
  const controller: VirtualController = {
    scrollToIndex(...to) {
      const list = bound.get(controller);
      if (list?.scroll) list.scroll(...to);
      else waiting.set(controller, to);
    },
    get range() {
      return bound.get(controller)?.range() ?? null;
    },
  };
  return controller;
}

export interface VirtualHandle<T> {
  /** After every draw: places the new rows and takes the props of now. */
  update(props: VirtualScrollerProps<T>): void;
  destroy(): void;
}

/**
 * Keeps the rows of `root` in step with its scroll. `root` holds one canvas element, which holds the drawn rows, each
 * with its index in `data-index`. `draw` gets the indices to draw, in order.
 */
export function mountVirtual<T>(root: HTMLElement, first: VirtualScrollerProps<T>, draw: (rows: readonly number[]) => void): VirtualHandle<T> {
  adopt(root);
  const canvas = root.firstElementChild as HTMLElement;
  let props = first;
  /** Measured heights by row key, kept while a row is out of the page. */
  const heights = new Map<string | number, number>();
  const observed = new Map<HTMLElement, number>();
  const sizeOf = (index: number): number => {
    const { items, estimate = ESTIMATE, gap = 0 } = props;
    const height = heights.get(rowKey(props, index)) ?? (typeof estimate === 'function' ? estimate(items[index] as T, index) : estimate);
    return height + (index < items.length - 1 ? gap : 0);
  };
  // Limit: every measured batch adds up all heights again, O(n). A tree of sums past some hundred thousand rows.
  const measure = () => measuredAxis(Array.from({ length: props.items.length }, (_, index) => sizeOf(index)));
  const axis = createScrollAxis(measure(), props.overscan ?? ROW_OVERSCAN_PX);
  let drawn: readonly number[] = [];
  let reached = -1;
  let seen = '';
  /** Where a jump is going, until the rows there are measured or the user scrolls. */
  let aim: { index: number; align: ScrollAlign } | undefined;
  let ended = 0;

  const focused = (): number => {
    const row = activeIn(root)?.closest<HTMLElement>('[data-index]');
    return row?.parentElement === canvas ? Number(row.dataset['index']) : -1;
  };
  const visible = () => {
    const count = props.items.length;
    if (!count) return { start: 0, end: 0 };
    const [top, bottom] = [axis.scroll, axis.scroll + axis.viewport];
    let { start, end } = axis.range();
    while (start < end - 1 && itemStart(axis.axis, start + 1) <= top) start++;
    while (end > start + 1 && itemStart(axis.axis, end - 1) >= bottom) end--;
    return { start, end };
  };
  const render = () => {
    const count = props.items.length;
    const range = axis.range();
    // The row that holds focus stays, or scrolling it away would drop the focus.
    const next = mountIndices(range, [focused()].filter((index) => index < count));
    if (next.length !== drawn.length || next.some((index, at) => index !== drawn[at])) draw((drawn = next));
    if (axis.viewport === 0) return;
    const now = visible();
    if (seen !== `${now.start} ${now.end}`) {
      seen = `${now.start} ${now.end}`;
      props.onRangeChange?.(now);
    }
    if (range.end === count && reached !== count) {
      reached = count;
      props.onEndReached?.();
    }
  };
  const place = () => {
    canvas.style.height = `${axisExtent(axis.axis)}px`;
    for (const [row, index] of observed) if (index < props.items.length) row.style.transform = `translateY(${itemStart(axis.axis, index)}px)`;
  };
  const scrollTo = (top: number) => {
    if (Math.abs(root.scrollTop - top) >= 1) root.scrollTop = top;
    axis.setScroll(root.scrollTop);
  };
  const go = () => {
    if (!aim) return;
    const start = itemStart(axis.axis, aim.index);
    const size = sizeOf(aim.index) - (aim.index < props.items.length - 1 ? (props.gap ?? 0) : 0);
    const last = start + size - axis.viewport;
    const { scroll } = axis;
    const { align } = aim;
    scrollTo(Math.max(0, align === 'start' ? start : align === 'end' ? last : align === 'center' ? (start + last) / 2 : start < scroll ? start : last > scroll ? Math.min(last, start) : scroll));
  };
  /** Takes new heights, keeping what is in view where it is. */
  const settle = (sizes: ReadonlyMap<HTMLElement, number>) => {
    let changed = false;
    let above = 0;
    for (const [row, height] of sizes) {
      const index = observed.get(row);
      if (index === undefined || index >= props.items.length || height === 0) continue;
      const key = rowKey(props, index);
      const was = heights.get(key) ?? sizeOf(index) - (index < props.items.length - 1 ? (props.gap ?? 0) : 0);
      heights.set(key, height);
      if (Math.abs(was - height) < 0.5) continue;
      changed = true;
      if (itemStart(axis.axis, index) + was <= axis.scroll) above += height - was;
    }
    if (!changed) return;
    axis.setAxis(measure());
    place();
    if (aim) go();
    else if (above) scrollTo(axis.scroll + above);
    render();
  };

  const sizes = new ResizeObserver((entries) => {
    settle(new Map(entries.filter((entry) => entry.target !== root).map((entry) => [entry.target as HTMLElement, entry.borderBoxSize[0]!.blockSize])));
    if (!entries.some((entry) => entry.target === root)) return;
    axis.setViewport(root.clientHeight);
    go();
    render();
  });
  const onScroll = () => axis.setScroll(root.scrollTop);
  const release = () => (aim = undefined);
  const onScrolled = () => {
    onScroll();
    // Well away, since the end itself moves while rows are measured.
    if (axisExtent(axis.axis) - axis.scroll - axis.viewport > axis.viewport + (props.overscan ?? ROW_OVERSCAN_PX)) reached = -1;
    render();
    clearTimeout(ended);
    if (aim) ended = view.setTimeout(release, 200);
  };
  const view = root.ownerDocument.defaultView!;
  const BY_HAND = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;
  const scroll: Scroll = (index, { align = 'auto' } = {}) => {
    const count = props.items.length;
    if (!count) return;
    aim = { index: Math.max(0, Math.min(count - 1, Math.trunc(index))), align };
    go();
    render();
    clearTimeout(ended);
    ended = view.setTimeout(release, 200);
  };
  let held: VirtualController | undefined;
  const bind = (to: VirtualController | undefined) => {
    if (held === to) return;
    if (held) bound.delete(held);
    held = to;
    if (!to) return;
    bound.set(to, { scroll, range: visible });
    const asked = waiting.get(to);
    waiting.delete(to);
    if (asked) scroll(...asked);
  };
  /** Reads the rows the framework drew. */
  const collect = () => {
    const fresh = new Map<HTMLElement, number>();
    const rows = new Set([...canvas.children] as HTMLElement[]);
    for (const row of observed.keys())
      if (!rows.has(row)) {
        sizes.unobserve(row);
        observed.delete(row);
      }
    for (const row of rows) {
      const index = Number(row.dataset['index']);
      if (observed.get(row) !== index) fresh.set(row, 0);
      if (!observed.has(row)) sizes.observe(row);
      observed.set(row, index);
    }
    // In the same frame, so a row never shows over the next one.
    for (const row of fresh.keys()) fresh.set(row, row.getBoundingClientRect().height);
    place();
    settle(fresh);
  };

  if (props.height !== undefined) root.style.height = `${props.height}px`;
  canvas.classList.add('is-placed');
  axis.setViewport(root.clientHeight);
  axis.subscribe(render);
  collect();
  if (props.initialIndex !== undefined) scroll(props.initialIndex, { align: 'start' });
  bind(props.controller);
  sizes.observe(root);
  root.addEventListener('scroll', onScrolled, { passive: true });
  for (const type of BY_HAND) root.addEventListener(type, release, { passive: true });
  render();
  return {
    update(next) {
      const was = props;
      const { start, end } = visible();
      const offset = axis.scroll - (end ? itemStart(axis.axis, start) : 0);
      props = next;
      if (next.height !== was.height) root.style.height = next.height === undefined ? '' : `${next.height}px`;
      const count = next.items.length;
      if (next.items !== was.items || next.gap !== was.gap) {
        if (aim && aim.index >= count) aim = undefined;
        axis.setAxis(measure());
      }
      if (next.items !== was.items && next.itemKey) {
        const key = (props: VirtualScrollerProps<T>, index: number) => (index < props.items.length ? rowKey(props, index) : undefined);
        if (count !== was.items.length || next.items.some((_, index) => key(next, index) !== key(was, index))) reached = -1;
        const first = key(was, start);
        // The rows in view moved together, so others came or went above them. After a sort there is no place to hold.
        if (end && !aim && axis.scroll > 0 && key(next, start) !== first) {
          const to = next.items.findIndex((_, index) => key(next, index) === first);
          if (to >= 0 && key(next, to + end - 1 - start) === key(was, end - 1)) {
            canvas.style.height = `${axisExtent(axis.axis)}px`;
            scrollTo(itemStart(axis.axis, to) + offset);
          }
        }
      }
      collect();
      bind(next.controller);
      render();
    },
    destroy() {
      clearTimeout(ended);
      bind(undefined);
      sizes.disconnect();
      root.removeEventListener('scroll', onScrolled);
      for (const type of BY_HAND) root.removeEventListener(type, release);
    },
  };
}
