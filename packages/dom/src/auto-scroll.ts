/**
 * Edge auto-scroll for a drag: while the pointer sits near an edge of the dragged-over pane, the pane scrolls that
 * way every frame and the drag follows. The band and the top speed are the Gantt and Kanban numbers.
 */
const EDGE_PX = 32;
const MAX_PX = 20;

/** px per frame for a pointer `d` px from an edge: none outside the band, fastest at the edge and past it. */
const speed = (d: number): number => (d >= EDGE_PX ? 0 : Math.min(MAX_PX, Math.ceil(((EDGE_PX - d) / EDGE_PX) * MAX_PX)));

export interface EdgeScroll {
  /** The pointer of a running drag is at viewport `x`, `y`: starts the loop, or keeps it going. */
  readonly move: (x: number, y: number) => void;
  /** Release, cancel, Escape, lost capture, destroy. Safe to call when nothing is running. */
  readonly stop: () => void;
}

/**
 * Scrolls `el` while a drag holds the pointer within 32 px inside its edges. `onScroll` runs after each frame that
 * moved, so the drag can place itself where the pointer now is; the caller keeps feeding `move` from its own
 * `pointermove` and must call `stop` when the drag ends. `inset` reads how much of the top edge a sticky header
 * covers, so the band starts below it.
 */
export function edgeScroll(el: HTMLElement, onScroll: () => void, inset: () => number = () => 0): EdgeScroll {
  const win = el.ownerDocument.defaultView as Window;
  let frame = 0;
  let at = { x: 0, y: 0 };
  const tick = (): void => {
    frame = 0;
    const r = el.getBoundingClientRect();
    const left = r.left + el.clientLeft;
    const top = r.top + el.clientTop;
    const dx = speed(left + el.clientWidth - at.x) - speed(at.x - left);
    const dy = speed(top + el.clientHeight - at.y) - speed(at.y - top - inset());
    if (!dx && !dy) return;
    const was = [el.scrollLeft, el.scrollTop];
    // Physical px in both directions: in `rtl` scrollLeft runs from -(scrollWidth - clientWidth) to 0 (the CSSOM
    // definition), and a positive step still moves the view to the right.
    el.scrollLeft += dx;
    el.scrollTop += dy;
    if (el.scrollLeft !== was[0] || el.scrollTop !== was[1]) onScroll();
    frame = win.requestAnimationFrame(tick);
  };
  return {
    move(x, y) {
      at = { x, y };
      if (!frame) frame = win.requestAnimationFrame(tick);
    },
    stop() {
      win.cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
