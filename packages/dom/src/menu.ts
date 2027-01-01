/**
 * The gestures that ask for a menu on a record: a right click, a long press lifted in place, and Shift+F10 or the menu
 * key on the focused record. The view says what a gesture hit; the app draws the menu.
 */
import { activeIn } from './focus.ts';
import { LONG_PRESS_MS, LONG_PRESS_TOLERANCE_PX } from './long-press.ts';
import type { MenuInfo, OpenInfo } from './view.ts';

/** A field keeps the browser's own menu, which holds its paste and its spelling. */
const FIELD = 'input:not([type=checkbox],[type=radio],[type=button]),textarea,[contenteditable]:not([contenteditable=false])';

/**
 * Reports to `onMenu` each menu gesture on a record in `root`. `hit` answers the record, part and start under an element,
 * or null where there is none, and the gesture is then left alone. `hit` also gets the gesture's client pixels, or null
 * for a key, for a view whose marks are not elements; such a view names what the key's menu goes under in `focused`.
 * Returns what takes the listeners off.
 *
 * A finger's press is reported as it lifts, not at half a second, since the same press picks the record up for a drag:
 * a finger that moved was dragging. A record the view draws again during the press is still the one reported.
 */
export function watchMenu<R, Hit extends object = Omit<OpenInfo<R>, 'event'>>(
  root: HTMLElement,
  hit: (target: Element, at: { readonly x: number; readonly y: number } | null) => Hit | null,
  onMenu: (menu: Hit & Pick<MenuInfo<R>, 'x' | 'y' | 'event'>) => void,
  focused: () => Element | null = () => activeIn(root),
): () => void {
  const doc = root.ownerDocument;
  const win = doc.defaultView as Window;
  const off = new AbortController();
  const listen = (on: EventTarget, type: string, fn: (e: never) => void): void => on.addEventListener(type, fn as EventListener, { capture: true, signal: off.signal });
  const at = (e: Event): Hit | null => {
    const path = e.composedPath();
    const target = path[0] as Element;
    return !path.includes(root) || target.closest(FIELD) ? null : hit(target, byKey ? null : { x: (e as MouseEvent).clientX, y: (e as MouseEvent).clientY });
  };
  /** The finger down on a record: what it hit, where, and since when. */
  let press: { readonly pointer: number; readonly info: Hit; readonly x: number; readonly y: number; readonly since: number; moved: boolean } | null = null;
  /** Whether the last input was a key, so a `contextmenu` is the keyboard's and its point is the browser's own guess. */
  let byKey = false;
  /** What the last key gesture came to. The browser sends its own `contextmenu` for the same key after it. */
  let keyed: { readonly prevented: boolean } | null = null;

  /** Under the focused record, as a menu button opens its menu, held inside the window. */
  const fromKey = (e: Event, info: Hit): void => {
    const r = (focused() ?? root).getBoundingClientRect();
    const rtl = win.getComputedStyle(root).direction === 'rtl';
    const inside = (v: number, max: number): number => Math.min(Math.max(v, 0), max);
    onMenu({ ...info, x: inside(rtl ? r.right : r.left, win.innerWidth), y: inside(r.bottom, win.innerHeight), event: e });
  };

  listen(doc, 'pointerdown', (e: PointerEvent) => {
    byKey = false;
    keyed = null;
    // A second finger is a pinch or a scroll, not a press.
    const info = press === null && e.pointerType === 'touch' ? at(e) : null;
    press = info && { pointer: e.pointerId, info, x: e.clientX, y: e.clientY, since: e.timeStamp, moved: false };
    // At the pressed element too: a redraw may take it out of the page, and its touch still ends there.
    if (press) e.composedPath()[0]?.addEventListener('touchend', lifted as EventListener, { once: true });
  });
  // A mouse press may come without a `pointerdown`: Firefox with touch input on sends `mousedown` alone.
  listen(doc, 'mousedown', () => {
    byKey = false;
    keyed = null;
  });
  listen(doc, 'pointermove', (e: PointerEvent) => {
    if (press?.pointer === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > LONG_PRESS_TOLERANCE_PX) press.moved = true;
  });
  listen(doc, 'pointercancel', (e: PointerEvent) => {
    if (press?.pointer === e.pointerId) press = null;
  });
  /** On `touchend`, whose `preventDefault()` keeps the click and the double click from following a held press. */
  const lifted = (e: TouchEvent): void => {
    const p = press;
    press = null;
    if (!p || p.moved || e.timeStamp - p.since < LONG_PRESS_MS || off.signal.aborted) return;
    e.preventDefault();
    onMenu({ ...p.info, x: p.x, y: p.y, event: e });
  };

  listen(doc, 'contextmenu', (e: MouseEvent) => {
    if (keyed) {
      if (keyed.prevented) e.preventDefault();
      return;
    }
    // Android's own long press: the lift reports it, and the browser's menu would end the touch first.
    if (press) return e.preventDefault();
    const info = at(e);
    if (!info) return;
    if (byKey) fromKey(e, info);
    else onMenu({ ...info, x: e.clientX, y: e.clientY, event: e });
  });
  listen(doc, 'keydown', (e: KeyboardEvent) => {
    byKey = true;
    keyed = null;
    if (!(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) || e.ctrlKey || e.metaKey || e.altKey) return;
    const info = at(e);
    if (!info) return;
    fromKey(e, info);
    keyed = { prevented: e.defaultPrevented };
  });
  return () => off.abort();
}
