/**
 * The description box the Gantt, the Scheduler and the Timeline view share. A view builds one only when its `tooltip`
 * option is set, so a view without it carries none of this and draws exactly as before.
 *
 * The box is a `popover="manual"` element. The top layer puts it over a scrolled container and over an open modal
 * `<dialog>` without a z-index, and `manual` neither light-dismisses nor closes the view's own `auto` popover (the
 * "+K" list), so Escape is this module's to handle. Measured in Chrome 159, Firefox 146 and WebKit 26:
 * the three agree on all of that, and only Chrome and WebKit have CSS anchor positioning, which is why the box is
 * placed from script instead.
 */
import { adoptStyle } from './style.ts';

/** px between the box and what it stands beside. */
const GAP = 8;
/** How long a pointer rests on an element before its box opens, so a sweep across many bars opens none. */
const OPEN_MS = 300;
/** How long the box stays after the pointer leaves it and its element, so the pointer can cross the gap to it. */
const CLOSE_MS = 150;

/** A rectangle in viewport px. A pointer is one of width and height 0. */
export interface TooltipAnchor {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Where a box `w` x `h` px goes beside `anchor`, in a box `width` x `height` px: after it in the reading direction,
 * from its top down; before it, or from its bottom up, where it would cross that edge; then inside the box.
 */
export function placeTooltip(anchor: TooltipAnchor, w: number, h: number, width: number, height: number, rtl: boolean): { x: number; y: number } {
  const right = anchor.x + anchor.width + GAP;
  const left = anchor.x - GAP - w;
  const [after, before] = rtl ? [left, right] : [right, left];
  const fits = (x: number): boolean => x >= 0 && x + w <= width;
  const x = fits(after) || !fits(before) ? after : before;
  const y = anchor.y + h > height ? anchor.y + anchor.height - h : anchor.y;
  return { x: Math.max(0, Math.min(x, width - w)), y: Math.max(0, Math.min(y, height - h)) };
}

/** The content of one open box, with the shape of a view's content factories. */
export interface TooltipView<C> {
  /** The box now describes another record, or the same record changed. */
  update(ctx: C): void;
  /** Called once, when the box closes. */
  destroy(): void;
}

/**
 * Fills `box` with the description of one record. `box` is the view's own popover, already placed beside the element
 * the box is for. An app that would rather open its own kit's box leaves `box` empty, which hides it, and anchors its
 * own to `ctx.anchor`: the call opens it, `update` follows the record, and `destroy` closes it.
 */
export type TooltipFactory<C> = (box: HTMLElement, ctx: C) => TooltipView<C>;

/** The element a box is for and the key of what it draws now. */
export interface TooltipTarget {
  readonly el: HTMLElement;
  /** The view's own key for the drawn box. An open box follows this key, not the element, through a recycle. */
  readonly key: string;
}

/** What one view tells the shared box about itself. */
export interface TooltipHost<C> {
  /** The pane the drawn boxes live in: an element of it that scrolls out of this one closes the box. */
  readonly scroller: HTMLElement;
  readonly rtl: boolean;
  /** The element under the pointer or the focus that has a box, or null for anything else in the view. */
  at(node: Element): TooltipTarget | null;
  /** The element drawing `key` now: null once it scrolled away, was recycled to another record, or was deleted. */
  shown(key: string): HTMLElement | null;
  /** What the app's factory gets for `el`, or null once the record is gone. */
  context(el: HTMLElement, key: string): C | null;
  /** True while a drag, a keyboard move, an open editor or an open list owns the pointer and the Escape key. */
  busy(): boolean;
  /** The app's `tooltip` option. */
  draw: TooltipFactory<C>;
}

export interface Tooltip {
  /** Run at the end of a repaint: follows the record to the element drawing it now, redraws the box, or closes it. */
  sync(): void;
  destroy(): void;
}

// The chart tooltip's surface, so the suite's two description boxes read as one. The fallbacks are the `clean` tokens
// of @flowact/ui-css, which this package does not import.
const STYLE = `
.fs-tip{position:fixed;inset:auto;left:0;top:0;margin:0;box-sizing:border-box;max-width:min(320px,100vw - 16px);padding:6px 10px;border:var(--fs-pop-border-width,1px) solid var(--fs-border,#d9d9d9);border-radius:var(--fs-radius-tooltip,var(--fs-radius-popover,8px));background:var(--fs-pop-bg,var(--fs-bg,#fdfdfd));color:var(--fs-fg,#262626);font:calc(12px * var(--fs-text-scale,1))/1.35 var(--fs-font,system-ui,sans-serif);letter-spacing:var(--fs-letter-spacing);box-shadow:var(--fs-elev-popover,0 0 0 1px #00000005,0 4px 12px #00000014,0 2px 4px #0000000d);overflow-wrap:anywhere}
/* An app that opens its own kit's box instead draws nothing in this one, and an empty surface must not show. */
.fs-tip:empty{display:none}
@media (forced-colors:active){.fs-tip{forced-color-adjust:none;border-color:CanvasText;background:Canvas;color:CanvasText}}
`;

let instances = 0;

export function createTooltip<C>(root: HTMLElement, host: TooltipHost<C>): Tooltip {
  const doc = root.ownerDocument;
  const win = doc.defaultView as Window;
  adoptStyle(root, STYLE);

  /** The open box. `el` is what it stands beside, `point` the pointer that opened it, null from the keyboard. */
  let open: { key: string; el: HTMLElement; box: HTMLElement; view: TooltipView<C>; point: TooltipAnchor | null } | null = null;
  /** Escape dismissed this record: a pointer still on it does not open it again. */
  let dismissed: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;

  /**
   * Adds or drops this module's id, keeping what the view wrote. The box is read as the element's description, so a
   * screen reader hears what the screen shows; a repaint rewrites the attribute, which is why `sync` writes it again.
   */
  const describe = (el: HTMLElement, id: string | null): void => {
    const kept = (el.getAttribute('aria-describedby') ?? '').split(' ').filter((t) => t && !t.startsWith('fs-tip-'));
    const next = [...kept, ...(id === null ? [] : [id])].join(' ');
    if (next) el.setAttribute('aria-describedby', next);
    else el.removeAttribute('aria-describedby');
  };

  const place = (): void => {
    if (!open) return;
    const at = open.point ?? open.el.getBoundingClientRect();
    const { x, y } = placeTooltip(at, open.box.offsetWidth, open.box.offsetHeight, doc.documentElement.clientWidth, doc.documentElement.clientHeight, host.rtl);
    open.box.style.left = `${x}px`;
    open.box.style.top = `${y}px`;
  };
  // Content a framework renders after the factory returned has its size only then.
  const resize = new ResizeObserver(place);

  const close = (): void => {
    clearTimeout(timer);
    timer = undefined;
    if (!open) return;
    const { el, box, view } = open;
    open = null;
    describe(el, null);
    resize.unobserve(box);
    view.destroy();
    // Taking a shown popover out of the document closes it.
    box.remove();
  };

  /** Opens the box of `key` beside `el`, at `point` for a pointer or beside the whole element for the keyboard. */
  const show = (el: HTMLElement, key: string, point: TooltipAnchor | null): void => {
    const ctx = host.context(el, key);
    if (ctx === null) return;
    close();
    const box = doc.createElement('div');
    box.className = 'fs-tip';
    box.popover = 'manual';
    box.id = `fs-tip-${++instances}`;
    box.setAttribute('role', 'tooltip');
    root.append(box);
    open = { key, el, box, view: host.draw(box, ctx), point };
    describe(el, box.id);
    box.showPopover();
    resize.observe(box);
    place();
  };

  /** Runs `run` after `ms`, or, with no `run`, only drops what was waiting. */
  const later = (run?: () => void, ms = CLOSE_MS): void => {
    clearTimeout(timer);
    timer = run && setTimeout(run, ms);
  };

  const onScreen = (el: HTMLElement): boolean => {
    const a = el.getBoundingClientRect();
    const s = host.scroller.getBoundingClientRect();
    return a.right > s.left && a.left < s.right && a.bottom > s.top && a.top < s.bottom;
  };

  const sync = (): void => {
    if (!open) return;
    // A drag or a keyboard move repaints; that is where the box learns the view became busy.
    if (host.busy()) return close();
    const el = host.shown(open.key);
    const ctx = el && onScreen(el) ? host.context(el, open.key) : null;
    if (el === null || ctx === null) return close();
    if (el !== open.el) {
      describe(open.el, null);
      open.el = el;
    }
    describe(el, open.box.id);
    open.view.update(ctx);
    place();
  };

  const over = (e: PointerEvent): void => {
    // A touch takes no gesture here: a 0.5 s press picks the record up, and a tap is the view's own.
    if (e.pointerType === 'touch') return;
    if (host.busy()) return close();
    const node = e.target as Element;
    // WCAG 1.4.13: the pointer may rest on the box itself.
    if (open?.box.contains(node)) return later();
    const a = host.at(node);
    if (a === null) return out();
    if (a.key !== dismissed) dismissed = null;
    if (open?.key === a.key || dismissed === a.key) return later();
    const point = { x: e.clientX, y: e.clientY, width: 0, height: 0 };
    later(() => {
      // While the pointer rested, a scroll may have given the element to another record, or a move may have begun.
      if (a.el.isConnected && !host.busy() && host.at(a.el)?.key === a.key) show(a.el, a.key, point);
    }, OPEN_MS);
  };
  /** The pointer is on nothing with a box: one it opened goes, one the keyboard opened stays with the focus. */
  const out = (): void => {
    dismissed = null;
    if (open === null || open.point) later(close);
    else later();
  };
  /** A press is the start of a drag, a selection or an editor: the box goes at once, and the press is left alone. */
  const down = (e: PointerEvent): void => {
    if (!open?.box.contains(e.target as Node)) close();
  };
  const blurred = (): void => later(close);
  const focused = (e: FocusEvent): void => {
    if (host.busy()) return;
    const a = host.at(e.target as Element);
    if (a === null || open?.key === a.key) return later();
    // `:focus-visible`, so a press that only selects or starts a drag does not open a box the pointer did not ask for.
    if (!a.el.matches(':focus-visible')) return;
    dismissed = null;
    later();
    show(a.el, a.key, null);
  };
  /**
   * WCAG 1.4.13: Escape dismisses the box, wherever the focus is, without moving it. Inside the view the key is spent
   * on the box alone, so the selection it would clear or the slot it would step to waits for the next press; a busy
   * view keeps the key for its drag, move or editor, and outside the view the page keeps it.
   */
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || open === null || host.busy()) return;
    dismissed = open.key;
    close();
    // The path, not the target: from a shadow tree the document sees only its host.
    if (e.composedPath().includes(root)) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  /** A scroll of any ancestor, or a resized window, read after the view has repainted into it. */
  const moved = (): void => {
    if (open === null || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      sync();
    });
  };

  root.addEventListener('pointerover', over);
  root.addEventListener('pointerdown', down);
  root.addEventListener('pointerleave', out);
  root.addEventListener('focusin', focused);
  root.addEventListener('focusout', blurred);
  doc.addEventListener('keydown', onKey, true);
  doc.addEventListener('scroll', moved, true);
  win.addEventListener('resize', moved);

  return {
    sync,
    destroy() {
      close();
      if (frame) cancelAnimationFrame(frame);
      resize.disconnect();
      root.removeEventListener('pointerover', over);
      root.removeEventListener('pointerdown', down);
      root.removeEventListener('pointerleave', out);
      root.removeEventListener('focusin', focused);
      root.removeEventListener('focusout', blurred);
      doc.removeEventListener('keydown', onKey, true);
      doc.removeEventListener('scroll', moved, true);
      win.removeEventListener('resize', moved);
    },
  };
}
