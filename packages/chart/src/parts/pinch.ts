/** Two fingers on a plot: how far apart they are against the start, and the point in the middle between them. */
export type Pinch = (factor: number, x: number, y: number) => void;

/** px two fingers count as apart at least, so a pinch that closes does not divide by 0. */
const NEAR = 10;

/**
 * Follows two fingers on `box`. `begin` gets the middle between them in client px as the second one lands, drops what the
 * first one had started, and gives what to call as they move, or null to leave them to the page. `factor` is what the
 * visible range is times the start's: below 1 as the fingers part. While they are followed no other listener of `box` or
 * inside it gets them, and the page neither scrolls nor zooms. One finger alone is never touched.
 */
export function watchPinch(box: HTMLElement, begin: (x: number, y: number) => Pinch | null): void {
  interface Finger {
    readonly x: number;
    readonly y: number;
    /** What it landed on, which its touch events go to until it lifts. */
    readonly on: EventTarget;
  }
  const fingers = new Map<number, Finger>();
  let follow: Pinch | null = null;
  let spread = NEAR;
  const now = (): { x: number; y: number; spread: number } => {
    const [a, b] = [...fingers.values()] as [Finger, Finger];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.max(NEAR, Math.hypot(a.x - b.x, a.y - b.y)) };
  };
  const hold = (e: Event): void => {
    if (follow && e.cancelable) e.preventDefault();
  };
  // Capture, so the fingers are read before the drags, the tooltip, and the press listeners inside the box.
  const on = (type: string, listener: (e: PointerEvent) => void): void => box.addEventListener(type, (e) => (e as PointerEvent).pointerType === 'touch' && listener(e as PointerEvent), true);
  on('pointerdown', (e) => {
    // A first finger starts afresh: the lift of an earlier one is lost when a redraw took the element it was on.
    if (e.isPrimary) {
      fingers.clear();
      follow = null;
    }
    if (follow) return e.stopImmediatePropagation();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, on: e.target! });
    if (fingers.size !== 2) return;
    const start = now();
    follow = begin(start.x, start.y);
    if (!follow) return;
    e.stopImmediatePropagation();
    spread = start.spread;
    for (const [id, finger] of fingers) {
      box.setPointerCapture(id);
      // A redraw can take the mark under a finger out of the box, and its touch events with it.
      finger.on.addEventListener('touchmove', hold, { passive: false });
    }
  });
  on('pointermove', (e) => {
    const finger = fingers.get(e.pointerId);
    if (!finger) return;
    fingers.set(e.pointerId, { ...finger, x: e.clientX, y: e.clientY });
    if (!follow) return;
    e.stopImmediatePropagation();
    const to = now();
    follow(spread / to.spread, to.x, to.y);
  });
  const end = (e: PointerEvent): void => {
    if (!fingers.delete(e.pointerId) || !follow) return;
    e.stopImmediatePropagation();
    follow = null;
  };
  on('pointerup', end);
  on('pointercancel', end);
  // `touch-action` lets two fingers scroll wherever one may, so the page is held here, and only while a pinch goes on.
  for (const type of ['touchstart', 'touchmove']) box.addEventListener(type, hold, { passive: false });
}
