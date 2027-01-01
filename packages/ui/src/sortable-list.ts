// SortableList: rows put in order by a handle, dragged, tapped or moved with the arrow keys. The frameworks draw the rows
// and own their order; this moves them on screen meanwhile and hands over the new order at the end.
import { activeIn } from '@flowact/dom/internal';
import { INNER_BUTTON } from './input.ts';
import { adoptWith } from './style.ts';
import { STORE_CSS } from './submit.ts';
import type { Attrs } from './types.ts';

export interface SortableItem {
  /** Unique in the list. */
  readonly value: string;
  /** Names the row to a screen reader, and is its text unless the app draws the row. */
  readonly label: string;
  /** Has no handle that works. Other rows still move past it. */
  readonly disabled?: boolean;
}
export interface SortableListMessages {
  /** The name of a handle. */
  move: (label: string) => string;
  /** Tells how to use a handle. */
  hint: string;
  /** Read out while a row moves. Positions count from 1. */
  lifted: (label: string, position: number, count: number) => string;
  moved: (label: string, position: number, count: number) => string;
  dropped: (label: string, position: number, count: number) => string;
  canceled: (label: string) => string;
}
export const SORTABLE_LIST_MESSAGES: SortableListMessages = {
  move: (label) => `Move ${label}`,
  hint: 'Press Space to pick up, the arrow keys to move, Space to drop and Escape to cancel.',
  lifted: (label, position, count) => `${label} picked up, position ${position} of ${count}`,
  moved: (label, position, count) => `${label}, position ${position} of ${count}`,
  dropped: (label, position, count) => `${label} dropped at position ${position} of ${count}`,
  canceled: (label) => `${label} is back where it was`,
};
export interface SortableListProps<T extends SortableItem = SortableItem> {
  /** The rows in their order. The app holds them. */
  items: readonly T[];
  /** The accessible name of the list. */
  label: string;
  disabled?: boolean;
  messages?: Partial<SortableListMessages>;
}
/** What a framework package hands over on every render. */
export type SortableListState = Omit<SortableListProps, 'label'> & { onChange: (items: SortableItem[]) => void };
export interface SortableHandle {
  update(state: SortableListState): void;
  destroy(): void;
}

export const SORTABLE_LIST_CLASS = { root: 'fs-sortable-box', list: 'fs-sortable', row: 'fs-sortable-row', handle: 'fs-btn fs-sortable-handle', body: 'fs-sortable-body' } as const;
export const SORTABLE_LIST_CSS =
  STORE_CSS +
  '.fs-sortable-box{position:relative;min-width:0}.fs-sortable{position:relative;display:grid;gap:6px;min-width:0;margin:0;padding:0;list-style:none;color:var(--fs-fg);font-size:var(--fs-control-font-size)}' +
  '.fs-sortable-row{position:relative;display:flex;align-items:center;gap:8px;box-sizing:border-box;min-width:0;min-height:var(--fs-control-lg);padding:6px 12px 6px 6px;border:1px solid var(--fs-border);border-radius:var(--fs-radius-field);background:var(--fs-card-bg);line-height:1.4}.fs-sortable-row:dir(rtl){padding:6px 6px 6px 12px}' +
  '.fs-sortable-body{flex:1;min-width:0;overflow-wrap:anywhere}.fs-btn.fs-sortable-handle{--_fg:var(--fs-muted-fg);cursor:grab;touch-action:none}.fs-sortable-handle:disabled{cursor:not-allowed}' +
  '.fs-sortable.is-moving > .fs-sortable-row{transition:transform var(--fs-duration) var(--fs-ease)}.fs-sortable.is-moving > .fs-sortable-row.is-lifted{z-index:1;border-color:var(--fs-primary);box-shadow:var(--fs-elev-popover)}.fs-sortable.is-dragging{user-select:none}.fs-sortable.is-dragging > .is-lifted{transition:none}.fs-sortable.is-dragging .fs-sortable-handle{cursor:grabbing}' +
  '@media (prefers-reduced-motion:reduce){.fs-sortable.is-moving > .fs-sortable-row{transition:none}}@media (forced-colors:active){.fs-sortable-row.is-lifted{outline:2px solid Highlight}}';
const adopt = adoptWith(SORTABLE_LIST_CSS);

/** The attributes of a handle, for the server too. */
export const sortableHandleAttrs = (item: SortableItem, messages: Partial<SortableListMessages> | undefined): Attrs => ({
  ...INNER_BUTTON,
  'data-size': 'sm',
  'data-handle': '',
  'aria-label': (messages?.move ?? SORTABLE_LIST_MESSAGES.move)(item.label),
});

/** `list` with the one at `from` moved to `to`. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** How near the edge of what scrolls a drag starts to scroll it, and how far each frame. */
const EDGE = 40;
const STEP = 10;
let count = 0;

/** `box` holds the list, and room beside it for what is only read out. */
export function mountSortable(box: HTMLElement, first: SortableListState): SortableHandle {
  adopt(box);
  const root = box.firstElementChild as HTMLElement;
  const doc = root.ownerDocument;
  const view = doc.defaultView as Window;
  const hint = doc.createElement('span');
  hint.id = `fs-sortable-${++count}`;
  hint.hidden = true;
  const status = doc.createElement('span');
  status.className = 'fs-unseen';
  status.setAttribute('role', 'status');
  box.append(hint, status);

  let state = first;
  let lifted: { from: number; to: number; value: string; label: string } | undefined;
  /** The pointer that drags, with where it took hold of the row. */
  let drag: { id: number; handle: HTMLElement; startX: number; startY: number; grip: number; y: number; moved: boolean; frame: number } | undefined;
  /** The click that ends a drag is not a tap. */
  let dragged = false;
  let refocus: string | undefined;

  const say = () => ({ ...SORTABLE_LIST_MESSAGES, ...state.messages });
  const rows = () => [...root.children] as HTMLElement[];
  const handleOf = (row: Element | undefined) => row?.querySelector<HTMLElement>(':scope > [data-handle]') ?? undefined;
  const rowOf = (target: EventTarget | null) => {
    const handle = (target as Element | null)?.closest?.<HTMLElement>('[data-handle]');
    return handle && handle.parentElement?.parentElement === root && !handle.matches(':disabled') ? { handle, at: rows().indexOf(handle.parentElement) } : undefined;
  };

  function dress() {
    hint.textContent = say().hint;
    for (const row of rows()) handleOf(row)?.setAttribute('aria-describedby', hint.id);
  }

  /** Every row where it would stand if this were the end. */
  function show() {
    const all = rows();
    if (!lifted) return;
    const { from, to } = lifted;
    const own = all[from] as HTMLElement;
    const gap = all.length > 1 ? (all[1] as HTMLElement).offsetTop - (all[0] as HTMLElement).offsetTop - (all[0] as HTMLElement).offsetHeight : 0;
    const room = own.offsetHeight + gap;
    const order = moveItem(all, from, to);
    // The rows keep their own heights, so where the lifted one stands follows from those before it.
    const before = order.slice(0, to).reduce((sum, row) => sum + row.offsetHeight + gap, (all[0] as HTMLElement).offsetTop);
    all.forEach((row, at) => {
      const by = row === own ? (drag?.moved ? drag.y - drag.grip - root.getBoundingClientRect().top - own.offsetTop : before - own.offsetTop) : at > from && at <= to ? -room : at < from && at >= to ? room : 0;
      row.style.transform = by ? `translateY(${by}px)` : '';
      row.classList.toggle('is-lifted', row === own);
    });
  }
  function clear() {
    root.classList.remove('is-moving', 'is-dragging');
    for (const row of rows()) {
      row.style.transform = '';
      row.classList.remove('is-lifted');
    }
    if (drag) view.cancelAnimationFrame(drag.frame);
    drag = undefined;
    lifted = undefined;
  }

  function lift(at: number) {
    const item = state.items[at];
    if (!item) return;
    lifted = { from: at, to: at, value: item.value, label: item.label };
    root.classList.add('is-moving');
    status.textContent = say().lifted(item.label, at + 1, state.items.length);
    show();
  }
  function moveTo(to: number) {
    if (!lifted) return;
    const next = Math.max(0, Math.min(to, state.items.length - 1));
    if (next !== lifted.to) {
      lifted.to = next;
      status.textContent = say().moved(lifted.label, next + 1, state.items.length);
    }
    show();
  }
  function drop() {
    if (!lifted) return;
    const { from, to, label, value } = lifted;
    clear();
    status.textContent = say().dropped(label, to + 1, state.items.length);
    if (from === to) return;
    refocus = value;
    state.onChange(moveItem(state.items, from, to));
  }
  function cancel() {
    if (!lifted) return;
    const { label } = lifted;
    clear();
    status.textContent = say().canceled(label);
  }

  /** The place after every row whose middle the leading edge of the dragged one has passed. */
  function aim() {
    if (!lifted || !drag) return;
    const { from } = lifted;
    const all = rows();
    const top = drag.y - drag.grip - root.getBoundingClientRect().top;
    const bottom = top + (all[from] as HTMLElement).offsetHeight;
    moveTo(all.filter((row, at) => at !== from && (at < from ? top : bottom) > row.offsetTop + row.offsetHeight / 2).length);
  }
  const scroller = (): Element => {
    for (let el = root.parentElement; el; el = el.parentElement) if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(view.getComputedStyle(el).overflowY)) return el;
    return doc.scrollingElement ?? doc.documentElement;
  };
  /** Scrolls while the pointer rests near an edge. */
  function roll(pane: Element) {
    if (!drag) return;
    const page = pane === doc.scrollingElement;
    const rect = pane.getBoundingClientRect();
    const [top, bottom] = page ? [0, view.innerHeight] : [Math.max(rect.top, 0), Math.min(rect.bottom, view.innerHeight)];
    const by = drag.y < top + EDGE ? -STEP : drag.y > bottom - EDGE ? STEP : 0;
    const was = pane.scrollTop;
    if (by) pane.scrollTop += by;
    if (pane.scrollTop !== was) aim();
    drag.frame = view.requestAnimationFrame(() => roll(pane));
  }

  const onDown = (e: PointerEvent) => {
    dragged = false;
    const hit = rowOf(e.target);
    if (!hit || e.button !== 0 || !e.isPrimary || state.disabled) return;
    const row = rows()[hit.at] as HTMLElement;
    drag = { id: e.pointerId, handle: hit.handle, startX: e.clientX, startY: e.clientY, grip: e.clientY - row.getBoundingClientRect().top, y: e.clientY, moved: false, frame: 0 };
    hit.handle.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.y = e.clientY;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 4) return;
      drag.moved = true;
      const at = rows().indexOf(drag.handle.parentElement as HTMLElement);
      // A row picked up by a tap before gives way to this one.
      if (lifted) {
        const own = drag;
        drag = undefined;
        clear();
        drag = own;
      }
      lift(at);
      root.classList.add('is-dragging');
      roll(scroller());
    }
    aim();
  };
  const onUp = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) return void (drag = undefined);
    dragged = true;
    drop();
  };
  const onLost = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved) cancel();
    else drag = undefined;
  };

  /** A tap, Space or Enter: picks up, and drops. A tap on another handle drops there, for whoever cannot drag. */
  const onClick = (e: MouseEvent) => {
    const hit = rowOf(e.target);
    if (dragged || !hit || state.disabled) return void (dragged = false);
    if (!lifted) return lift(hit.at);
    if (hit.at !== lifted.from) moveTo(hit.at);
    drop();
  };
  const onKey = (e: KeyboardEvent) => {
    if (!lifted || e.isComposing) return;
    if (e.key === 'Tab') return cancel();
    if (e.key === 'Escape') cancel();
    else if (drag?.moved) return;
    else if (e.key === 'ArrowUp') moveTo(lifted.to - 1);
    else if (e.key === 'ArrowDown') moveTo(lifted.to + 1);
    else if (e.key === 'Home') moveTo(0);
    else if (e.key === 'End') moveTo(state.items.length - 1);
    else return;
    rows()[lifted?.from ?? -1]?.scrollIntoView({ block: 'nearest' });
    e.preventDefault();
    e.stopPropagation();
  };
  const onAway = (e: Event) => {
    if (lifted && !drag && !root.contains(e.target as Node)) cancel();
  };

  root.addEventListener('pointerdown', onDown);
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerup', onUp);
  root.addEventListener('pointercancel', onLost);
  root.addEventListener('lostpointercapture', onLost);
  root.addEventListener('click', onClick);
  // Captured on the page: during a drag focus may be elsewhere, and a dialog around must not take the Escape.
  doc.addEventListener('keydown', onKey, true);
  doc.addEventListener('pointerdown', onAway, true);
  dress();

  return {
    update(next) {
      const same = next.items.length === state.items.length && next.items.every((item, at) => item.value === state.items[at]?.value);
      if (!same || next.disabled) clear();
      state = next;
      dress();
      if (refocus === undefined || same) return;
      const handle = handleOf(rows()[next.items.findIndex((item) => item.value === refocus)]);
      refocus = undefined;
      // A framework that takes the row out and puts it back loses the focus on the way.
      const now = activeIn(root);
      if (handle && now !== handle && (!now || now === doc.body)) handle.focus({ preventScroll: true });
    },
    destroy() {
      clear();
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointercancel', onLost);
      root.removeEventListener('lostpointercapture', onLost);
      root.removeEventListener('click', onClick);
      doc.removeEventListener('keydown', onKey, true);
      doc.removeEventListener('pointerdown', onAway, true);
      hint.remove();
      status.remove();
    },
  };
}
