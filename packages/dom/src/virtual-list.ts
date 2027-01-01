/**
 * Framework-free virtual list. Only the rows in the scroll window (plus overscan) exist in the
 * DOM; row elements are recycled as the window moves. Each row element gets one RowView from the
 * factory, and every view created is destroyed exactly once, so a wrapper can mount a framework
 * component in a row and trust the unmount.
 */
import { ROW_OVERSCAN_PX, axisExtent, createScrollAxis, createScrollCap, fixedAxis, itemStart, measuredAxis, type ScrollAxis } from '@flowact/virtual';
import { placeInOrder } from './a11y.ts';

export interface RowView<T> {
  /** Called when the row shows an item, first time and on every reuse or refresh. */
  update(item: T, index: number): void;
  destroy(): void;
}

/** Creates the view for one row element. The element is already in the DOM. */
export type RowFactory<T> = (el: HTMLElement) => RowView<T>;

export interface VirtualListOptions<T> {
  readonly count: number;
  /** Row height in px: one for every row, or each row's own, read again by `setCount`. */
  readonly rowHeight: number | ((index: number) => number);
  readonly item: (index: number) => T;
  readonly row: RowFactory<T>;
  readonly overscanPx?: number;
  /** Class for each row element. */
  readonly rowClass?: string;
  /**
   * Row kept mounted, on the same element, while it is outside the scroll window, such as the row that holds focus
   * or the Tab stop. Its element keeps showing that index, so focus and the element's identity survive a scroll.
   */
  readonly pin?: number;
}

export interface VirtualList {
  /** The scrolling element; the caller sizes it. */
  readonly element: HTMLElement;
  /** Index range of the scroll window in the DOM. The pinned row is also mounted when it is outside this range. */
  readonly mounted: { readonly start: number; readonly end: number };
  /** Changes the row count and re-runs update on every mounted row. */
  setCount(count: number): void;
  /** Re-runs update on every mounted row, after the data behind `item` changed. */
  refresh(): void;
  /** Changes the pinned row. Null, a negative index, or one at or past the count pins none. */
  setPin(index: number | null): void;
  scrollToIndex(index: number): void;
  destroy(): void;
}

interface Slot<T> {
  readonly el: HTMLElement;
  readonly view: RowView<T>;
  index: number;
}

export function createVirtualList<T>(container: HTMLElement, options: VirtualListOptions<T>): VirtualList {
  const { rowHeight, item, row } = options;
  let count = options.count;
  let pin = options.pin ?? null;
  const doc = container.ownerDocument;
  const scroller = doc.createElement('div');
  scroller.style.cssText = 'overflow:auto;height:100%;position:relative;contain:strict';
  // A scrollable region must take keyboard focus (WCAG 2.1.1). Components that manage focus inside, such as a grid with roving tabindex, set this to -1.
  scroller.tabIndex = 0;
  const canvas = doc.createElement('div');
  canvas.style.cssText = 'position:relative;width:100%';
  // So a `listitem` row is a child of its `list`: NVDA gives the arrow keys to a focused one only then.
  canvas.setAttribute('role', 'none');
  scroller.append(canvas);
  container.append(scroller);

  const heightOf = typeof rowHeight === 'number' ? () => rowHeight : rowHeight;
  const heights = () => (typeof rowHeight === 'number' ? fixedAxis(count, rowHeight) : measuredAxis(Array.from({ length: count }, (_, i) => rowHeight(i))));
  const axis: ScrollAxis = createScrollAxis(heights(), options.overscanPx ?? ROW_OVERSCAN_PX);
  // Rows past what a browser lays out: the canvas holds a window of them and `cap.offset` slides it. Under the cap
  // the offset stays 0 and every row keeps the place it had.
  const cap = createScrollCap();
  /** The offset the mounted rows were placed at. */
  let placed = 0;
  const byIndex = new Map<number, Slot<T>>();
  const spare: Slot<T>[] = [];
  let destroyed = false;

  const position = (slot: Slot<T>, index: number): void => {
    // A pinned row outside the window goes above the canvas: over the cap its own place can be past what a browser
    // lays out, and a place past the canvas would lengthen the scrollbar. Above it is out of sight at any scroll
    // position and adds no scrollable length.
    const { start, end } = axis.range();
    const away = cap.extent < axisExtent(axis.axis) && (index < start || index >= end);
    slot.el.style.transform = `translateY(${away ? -heightOf(index) : itemStart(axis.axis, index) - cap.offset}px)`;
  };

  const place = (slot: Slot<T>, index: number): void => {
    slot.index = index;
    slot.el.style.height = `${heightOf(index)}px`;
    position(slot, index);
    slot.view.update(item(index), index);
  };

  /** Puts the mounted rows where the window sits, after it slid under them. */
  const reposition = (): void => {
    if (cap.offset === placed) return;
    placed = cap.offset;
    for (const [index, slot] of byIndex) position(slot, index);
  };

  const mount = (i: number): void => {
    if (byIndex.has(i)) return;
    let slot = spare.pop();
    if (!slot) {
      const el = doc.createElement('div');
      el.style.cssText = 'position:absolute;top:0;left:0;right:0';
      if (options.rowClass) el.className = options.rowClass;
      canvas.append(el);
      slot = { el, view: row(el), index: -1 };
    }
    slot.el.hidden = false;
    byIndex.set(i, slot);
    place(slot, i);
  };

  const render = (): void => {
    const { start, end } = axis.range();
    const pinned = pin !== null && pin >= 0 && pin < count ? pin : -1;
    for (const [index, slot] of byIndex) {
      if ((index < start || index >= end) && index !== pinned) {
        byIndex.delete(index);
        spare.push(slot);
      }
    }
    /** The mounted rows top to bottom, for the page order below. */
    const order: Element[] = [];
    const add = (i: number): void => {
      mount(i);
      order.push(byIndex.get(i)!.el);
    };
    const away = pinned >= 0 && (pinned < start || pinned >= end);
    // A pinned row outside the window is drawn above the canvas over the cap (position), else at its own place.
    const first = away && (pinned < start || cap.extent < axisExtent(axis.axis));
    if (first) add(pinned);
    for (let i = start; i < end; i++) add(i);
    if (away && !first) add(pinned);
    // The page order is the screen order, after a scroll recycled the elements out of it (WCAG 1.3.2).
    placeInOrder(order);
    // Limit: spare rows stay in the DOM, hidden, until destroy; trim the pool if a window shrink ever leaves many behind.
    for (const slot of spare) slot.el.hidden = true;
  };

  /** False while the list is not laid out, in a hidden tab: every measurement off it reads 0. */
  const shown = (): boolean => scroller.clientHeight > 0;
  /** The scrollport last measured, kept while the list is hidden so its place survives a hidden tab. */
  let port = 0;
  /** Gives the canvas the length a browser takes and moves the mounted rows if that slid the window. */
  const sizeCanvas = (): void => {
    if (shown()) port = scroller.clientHeight;
    cap.resize(axisExtent(axis.axis), port);
    canvas.style.height = `${cap.extent}px`;
    // Under the cap the element is the truth and `cap.element` already agrees with it, so this writes only over
    // the cap; a hidden list takes no scroll position and would read back 0.
    if (shown() && scroller.scrollTop !== cap.element) scroller.scrollTop = cap.element;
    reposition();
  };

  axis.subscribe(render);
  const onScroll = (): void => {
    // A hidden list reads 0 for its scroll position. Taking that would throw away the place the browser restores
    // when the list is shown again.
    if (shown()) {
      cap.read(scroller.scrollTop);
      // Over the cap the bar is moved back now and then, under rows that do not move with it.
      if (scroller.scrollTop !== cap.element) scroller.scrollTop = cap.element;
    }
    axis.setScroll(cap.position);
    reposition();
  };
  scroller.addEventListener('scroll', onScroll, { passive: true });
  const resize = new ResizeObserver(() => {
    sizeCanvas();
    axis.setViewport(scroller.clientHeight);
  });
  resize.observe(scroller);
  sizeCanvas();
  axis.setViewport(scroller.clientHeight);
  render();

  return {
    element: scroller,
    get mounted() {
      return axis.range();
    },
    setCount(next) {
      count = next;
      axis.setAxis(heights());
      sizeCanvas();
      for (const [index, slot] of byIndex) place(slot, index);
    },
    refresh() {
      for (const [index, slot] of byIndex) place(slot, index);
    },
    setPin(index) {
      if (index === pin) return;
      pin = index;
      render();
    },
    scrollToIndex(index) {
      cap.go(itemStart(axis.axis, Math.max(0, Math.min(index, count))));
      // A hidden list refuses the write and reads back 0; the cap holds the move until the list is shown.
      if (shown()) scroller.scrollTop = cap.element;
      onScroll();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      resize.disconnect();
      scroller.removeEventListener('scroll', onScroll);
      for (const slot of [...byIndex.values(), ...spare]) slot.view.destroy();
      byIndex.clear();
      spare.length = 0;
      scroller.remove();
    },
  };
}
