/**
 * Dragging an element of the app into a view, such as a card from a list of work with no dates. The app makes the
 * element a source, a view registers itself as a zone, and the two meet at the pointer. Pointer events, not the
 * browser's own drag and drop, which sends nothing under a finger.
 */
import { rootOf } from './focus.ts';
import { holdPan, LONG_PRESS_MS, LONG_PRESS_TOLERANCE_PX } from './long-press.ts';
import type { DropPlace } from './view.ts';

/** What an element of the app stands for while it is dragged into a view. */
export interface DragItem {
  /** Handed back to the view's `dropIn` as it is. */
  readonly data: unknown;
  /** Wall-clock minutes the record will last, work minutes in the Gantt. Without it the view uses its own default length. */
  readonly duration?: number;
  /** What a refusal calls it while there is no record to name. */
  readonly label?: string;
  /** Called once a view has written the record, for an app that takes the element off its own list. */
  readonly onDrop?: () => void;
}

/** What a view's `dropIn` is given: the item's `data`, and the place it would take, in the axes `canDrop` is asked in. */
export interface DropIn {
  readonly data: unknown;
  readonly to: DropPlace;
  /** Whether the place is whole days, as a day of the Scheduler's month view is. */
  readonly allDay: boolean;
}

/** A view an item can be dropped on. */
export interface DropZone {
  readonly root: HTMLElement;
  /** The item is over the view at viewport `x`, `y`: draws where it would land. */
  over(item: DragItem, x: number, y: number): void;
  /** The item left the view, or the drag ended without a drop on it: takes the drawing away. */
  leave(): void;
  drop(item: DragItem, x: number, y: number): void;
}

const zones = new Set<DropZone>();
/** Makes a view take dropped items. Returns what ends it. */
export function dropZone(zone: DropZone): () => void {
  zones.add(zone);
  return () => void zones.delete(zone);
}

const THRESHOLD_PX = 4;

/** A press on a source: `item` once it is a drag, `ready` once a finger has held it. */
interface Press {
  readonly pointer: number;
  readonly x: number;
  readonly y: number;
  readonly touch: boolean;
  readonly off: AbortController;
  ready: boolean;
  timer: number;
  item?: DragItem;
  ghost?: HTMLElement;
  zone?: DropZone;
}

/**
 * Makes `el` something to drag into a view with `dropIn`. `item` is read as a drag starts; null starts none. A mouse
 * or a pen drags at once and a finger after a long press, so a list of sources still scrolls. A copy of the element
 * follows the pointer, and Escape gives up. A press that does not become a drag is a click as before, which is where
 * an app calls the view's `dropIn(item)` for a person who does not drag. Returns what takes the listeners off.
 */
export function dragSource(el: HTMLElement, item: DragItem | (() => DragItem | null)): () => void {
  const doc = el.ownerDocument;
  const win = doc.defaultView as Window;
  const off = new AbortController();
  let press: Press | null = null;
  let dragged = false;

  const zoneAt = (x: number, y: number): DropZone | undefined => [...zones].find((z) => z.root.isConnected && z.root.ownerDocument === doc && z.root.contains(rootOf(z.root).elementFromPoint(x, y)));

  const end = (): void => {
    const p = press;
    if (!p) return;
    press = null;
    win.clearTimeout(p.timer);
    p.ghost?.remove();
    p.zone?.leave();
    delete el.dataset.dragging;
    p.off.abort();
    if (el.hasPointerCapture(p.pointer)) el.releasePointerCapture(p.pointer);
  };
  const escape = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || !press?.item) return;
    e.preventDefault();
    e.stopPropagation();
    end();
  };
  /** The press becomes a drag: false when the app has nothing to drag now. */
  const start = (p: Press): boolean => {
    const given = typeof item === 'function' ? item() : item;
    if (!given) return false;
    p.item = given;
    dragged = true;
    const box = el.getBoundingClientRect();
    const ghost = el.cloneNode(true) as HTMLElement;
    ghost.removeAttribute('id');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    ghost.style.cssText += `;position:fixed;left:${box.left - p.x}px;top:${box.top - p.y}px;width:${box.width}px;height:${box.height}px;box-sizing:border-box;margin:0;opacity:.7;pointer-events:none;z-index:2147483647`;
    el.after(ghost);
    p.ghost = ghost;
    el.dataset.dragging = '';
    return true;
  };
  const listen = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, capture = false): void => el.addEventListener(type, fn, { capture, signal: off.signal });

  listen('pointerdown', (e) => {
    dragged = false;
    if (press || e.button !== 0) return;
    const p: Press = { pointer: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', off: new AbortController(), ready: e.pointerType !== 'touch', timer: 0 };
    press = p;
    if (p.touch) {
      p.timer = win.setTimeout(() => {
        // The copy lifts as the hold completes, so the finger sees it took before it moves.
        if (press !== p) return;
        p.ready = true;
        if (start(p)) follow(p, p.x, p.y);
        else end();
      }, LONG_PRESS_MS);
    }
    holdPan(el, e.pointerId, () => press === p && p.item !== undefined, e.target);
    // On the document: the pointer can leave the element before it has travelled far enough to be captured.
    const watch = { capture: true, signal: p.off.signal };
    doc.addEventListener('pointermove', move, watch);
    doc.addEventListener('pointerup', up, watch);
    doc.addEventListener('pointercancel', cancel, watch);
    doc.addEventListener('keydown', escape, watch);
    doc.addEventListener('selectstart', (s) => s.preventDefault(), watch);
  });
  const follow = (p: Press, x: number, y: number): void => {
    p.ghost!.style.transform = `translate(${x}px,${y}px)`;
    const zone = zoneAt(x, y);
    if (p.zone !== zone) p.zone?.leave();
    if (zone) p.zone = zone;
    else delete p.zone;
    zone?.over(p.item!, x, y);
  };
  const move = (e: PointerEvent): void => {
    const p = press;
    if (p?.pointer !== e.pointerId) return;
    if (!p.item) {
      const moved = Math.hypot(e.clientX - p.x, e.clientY - p.y);
      // A finger that travels before the hold completes scrolls.
      if (!p.ready) return void (moved > LONG_PRESS_TOLERANCE_PX && end());
      if (moved < THRESHOLD_PX) return;
      if (!start(p)) return end();
      el.setPointerCapture(e.pointerId);
    }
    follow(p, e.clientX, e.clientY);
  };
  const up = (e: PointerEvent): void => {
    const p = press;
    if (p?.pointer !== e.pointerId) return;
    const { item: dropped, zone } = p;
    end();
    if (dropped) zone?.drop(dropped, e.clientX, e.clientY);
  };
  const cancel = (e: PointerEvent): void => void (press?.pointer === e.pointerId && end());
  listen('lostpointercapture', (e) => void (press?.pointer === e.pointerId && press.item && end()));
  // The click that ends a drag is not a press of the app's own.
  listen('click', (e) => {
    if (!dragged) return;
    dragged = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  // The browser's own drag of a link or an image and Android's long press menu would each take the pointer.
  listen('dragstart', (e) => e.preventDefault());
  listen('contextmenu', (e) => void (press?.touch && e.preventDefault()));
  return () => {
    end();
    off.abort();
  };
}
