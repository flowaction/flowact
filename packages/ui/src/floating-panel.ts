// FloatingPanel: a window that leaves the page usable, moved by its head and sized by its corner, with a pointer or with
// the arrow keys of a handle for each. The frameworks draw a Dialog that is not modal; this moves it.
import { DIALOG_CLASS } from './dialog.ts';
import { BUTTON_CSS, buttonAttrs } from './button.ts';
import { mountGrip } from './glyph.ts';
import { watchSize } from './size.ts';
import { adoptWith } from './style.ts';
import { STORE_CSS } from './submit.ts';
import type { FocusTarget, WindowOpenProps } from './types.ts';

/** Where the panel is, in px of the window of the browser. */
export interface FloatingPlace {
  /** From the start side: the left, and the right in right-to-left text. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface FloatingPanelMessages {
  close: string;
  /** The name of the handle that moves the panel. */
  move: string;
  /** The name of the handle that sizes it. */
  resize: string;
  /** Tells how to use a handle. */
  hint: string;
  /** Read out after a key moved or sized it. */
  placed: (place: FloatingPlace) => string;
}
export const FLOATING_PANEL_MESSAGES: FloatingPanelMessages = {
  close: 'Close',
  move: 'Move',
  resize: 'Resize',
  hint: 'Use the arrow keys, with Shift for larger steps.',
  placed: ({ x, y, width, height }) => `${width} by ${height} pixels, ${x} from the side, ${y} from the top`,
};
export interface FloatingPanelProps extends WindowOpenProps {
  title: string;
  description?: string;
  /** Where it opens first. What is left out follows: the bottom corner at the end side, 360 px wide, as high as its content. */
  defaultPlace?: Partial<FloatingPlace>;
  /** Runs once a move or a resize ends, for an app that keeps the place. */
  onPlaceChangeEnd?: (place: FloatingPlace) => void;
  /** On unless `false`. */
  resizable?: boolean;
  /** 200 unless said. */
  minWidth?: number;
  /** 120 unless said. */
  minHeight?: number;
  /** The first focusable element unless said. `'content'` is the panel itself. */
  initialFocus?: FocusTarget;
  finalFocus?: FocusTarget;
  messages?: Partial<FloatingPanelMessages>;
}
/** What a framework package hands over on every read. */
export type FloatingState = { readonly [K in 'defaultPlace' | 'onPlaceChangeEnd' | 'resizable' | 'minWidth' | 'minHeight' | 'messages']?: FloatingPanelProps[K] | undefined };

const GAP = 24;
const STEP = 10;
const CSS =
  STORE_CSS +
  '.fs-window[data-floating]{position:fixed;max-width:none;max-height:none;margin:0;transition:none}.fs-window[data-floating] > .fs-window-body{flex:1 1 auto}' +
  '.fs-window[data-floating] > .fs-window-head{padding-block-end:4px;padding-inline-start:calc(var(--_pad) + 22px);cursor:grab;touch-action:none;user-select:none}.fs-window[data-moving] > .fs-window-head{cursor:grabbing}' +
  '.fs-float-tools{display:contents}.fs-btn.fs-float-move{--_fg:var(--fs-muted-fg);position:absolute;inset-block-start:calc(var(--_pad) - 2px);inset-inline-start:calc(var(--_pad) - 12px);cursor:grab;touch-action:none}' +
  '.fs-btn.fs-float-size{position:absolute;inset-block-end:0;inset-inline-end:0;width:24px;min-width:24px;height:24px;padding:0;border:0;background:none;cursor:nwse-resize;touch-action:none}.fs-float-size:dir(rtl){cursor:nesw-resize}' +
  '.fs-float-size::after{content:"";position:absolute;inset-block-end:5px;inset-inline-end:5px;width:8px;height:8px;border:solid var(--fs-muted-fg);border-width:0 2px 2px 0}.fs-float-size:dir(rtl)::after{border-width:0 0 2px 2px}.fs-window[data-floating]:has(.fs-float-size) > .fs-window-foot{padding-inline-end:32px}';
const adopt = adoptWith(BUTTON_CSS, CSS);

interface Box {
  left: number;
  top: number;
  width: number;
  /** Undefined while it is as high as its content. */
  height: number | undefined;
}
const between = (low: number, value: number, high: number) => Math.max(low, Math.min(value, Math.max(low, high)));
let count = 0;

/** One panel. It keeps its place while it is closed. `slot` is an element inside the window that the kit fills with the handles. */
export function createFloating(read: () => FloatingState): { mount(slot: HTMLElement): () => void } {
  let box: Box | undefined;
  return {
    mount(slot) {
      adopt(slot);
      const root = slot.closest<HTMLElement>(`.${DIALOG_CLASS.dialog.split(' ').at(-1)}`)!;
      const doc = slot.ownerDocument;
      const view = doc.defaultView as Window;
      const rtl = () => view.getComputedStyle(root).direction === 'rtl';
      const say = () => ({ ...FLOATING_PANEL_MESSAGES, ...read().messages });
      root.dataset['floating'] = '';

      const hint = doc.createElement('span');
      hint.id = `fs-float-${++count}`;
      hint.hidden = true;
      hint.textContent = say().hint;
      const status = doc.createElement('span');
      status.className = 'fs-unseen';
      status.setAttribute('role', 'status');
      const handle = (name: string, cls: string) => {
        const el = doc.createElement('button');
        for (const [key, value] of Object.entries(buttonAttrs({ variant: 'ghost', size: 'xs', label: name }))) if (value !== undefined) el.setAttribute(key, value === true ? '' : value);
        el.className = `fs-btn ${cls}`;
        el.setAttribute('aria-describedby', hint.id);
        return el;
      };
      const move = handle(say().move, 'fs-float-move');
      const mark = move.appendChild(doc.createElement('span'));
      mark.className = 'fs-icon-slot';
      mountGrip(mark);
      const size = read().resizable === false ? undefined : handle(say().resize, 'fs-float-size');
      slot.replaceChildren(move, ...(size ? [size] : []), hint, status);

      const width = () => doc.documentElement.clientWidth;
      const height = () => view.innerHeight;
      const place = (): FloatingPlace => {
        const at = root.getBoundingClientRect();
        return { x: Math.round(rtl() ? width() - at.right : at.left), y: Math.round(at.top), width: Math.round(at.width), height: Math.round(at.height) };
      };
      /** Draws the box, held inside the window. */
      const draw = () => {
        if (!box) return;
        const { minWidth = 200, minHeight = 120 } = read();
        const wide = between(minWidth, box.width, width());
        root.style.inset = 'auto';
        root.style.width = `${Math.min(wide, width())}px`;
        root.style.height = box.height === undefined ? 'auto' : `${Math.min(between(minHeight, box.height, height()), height())}px`;
        root.style.maxHeight = `${height()}px`;
        const now = root.getBoundingClientRect();
        root.style.left = `${between(0, box.left, width() - now.width)}px`;
        root.style.top = `${between(0, box.top, height() - now.height)}px`;
      };
      if (!box) {
        const { x = GAP, y, width: wide = 360, height: high } = read().defaultPlace ?? {};
        box = { left: 0, top: 0, width: wide, height: high };
        draw();
        const now = root.getBoundingClientRect();
        // `x` counts from the start side, and without one the panel stands at the end side.
        const fromLeft = (read().defaultPlace?.x === undefined) === rtl();
        box.left = fromLeft ? x : width() - now.width - x;
        box.top = y ?? height() - now.height - GAP;
      }
      draw();

      /** What the box is on screen, which the edges of the window may have changed. */
      const settle = (): Box => {
        const at = root.getBoundingClientRect();
        return (box = { left: at.left, top: at.top, width: at.width, height: box?.height === undefined ? undefined : at.height });
      };
      const shift = (from: Box, sizing: boolean, dx: number, dy: number, high: number) => {
        const { minWidth = 200, minHeight = 120 } = read();
        if (!sizing) box = { ...from, left: from.left + dx, top: from.top + dy };
        else {
          const wide = between(minWidth, from.width + (rtl() ? -dx : dx), rtl() ? from.left + from.width : width() - from.left);
          box = { left: rtl() ? from.left + from.width - wide : from.left, top: from.top, width: wide, height: between(minHeight, high + dy, height() - from.top) };
        }
        draw();
      };
      const done = () => {
        settle();
        read().onPlaceChangeEnd?.(place());
      };

      let drag: { id: number; el: Element; sizing: boolean; x: number; y: number; from: Box; high: number; moved: boolean } | undefined;
      const onDown = (e: PointerEvent) => {
        const target = e.target as Element;
        const sizing = !!size?.contains(target);
        const head = target.closest('.fs-window-head');
        if (e.button !== 0 || !e.isPrimary || !(sizing || move.contains(target) || (head?.parentElement === root && !target.closest('a,button,input,select,textarea')))) return;
        drag = { id: e.pointerId, el: target, sizing, x: e.clientX, y: e.clientY, from: settle(), high: root.getBoundingClientRect().height, moved: false };
        target.setPointerCapture(e.pointerId);
      };
      const onMove = (e: PointerEvent) => {
        if (drag?.id !== e.pointerId) return;
        const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        drag.moved = true;
        root.dataset['moving'] = '';
        shift(drag.from, drag.sizing, dx, dy, drag.high);
      };
      const end = (keep: boolean) => {
        if (!drag) return;
        const { moved, from } = drag;
        drag = undefined;
        delete root.dataset['moving'];
        if (!moved) return;
        if (keep) return done();
        box = from;
        draw();
      };
      const onUp = (e: PointerEvent) => void (drag?.id === e.pointerId && end(true));
      const onLost = (e: PointerEvent) => void (drag?.id === e.pointerId && end(false));
      const onKey = (e: KeyboardEvent) => {
        if (drag) {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          e.stopPropagation();
          return end(false);
        }
        // In a shadow root the page sees the host as the target.
        const on = e.composedPath()[0];
        const sizing = on === size;
        const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
        if (!by || (!sizing && on !== move) || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        const step = e.shiftKey ? STEP * 5 : STEP;
        shift(settle(), sizing, by[0] * step, by[1] * step, root.getBoundingClientRect().height);
        done();
        status.textContent = say().placed(place());
      };

      root.addEventListener('pointerdown', onDown);
      root.addEventListener('pointermove', onMove);
      root.addEventListener('pointerup', onUp);
      root.addEventListener('pointercancel', onLost);
      root.addEventListener('lostpointercapture', onLost);
      // Captured on the page, so an Escape during a drag does not close the panel.
      doc.addEventListener('keydown', onKey, true);
      view.addEventListener('resize', draw);
      const stop = watchSize(root, draw);
      return () => {
        stop();
        root.removeEventListener('pointerdown', onDown);
        root.removeEventListener('pointermove', onMove);
        root.removeEventListener('pointerup', onUp);
        root.removeEventListener('pointercancel', onLost);
        root.removeEventListener('lostpointercapture', onLost);
        doc.removeEventListener('keydown', onKey, true);
        view.removeEventListener('resize', draw);
        slot.replaceChildren();
      };
    },
  };
}
