/**
 * Touch long press for drags that start on a surface that also scrolls. A touch held for `LONG_PRESS_MS` that
 * moves at most `LONG_PRESS_TOLERANCE_PX` from where it landed starts the drag; moving farther first leaves the
 * touch to the browser as a scroll. Mouse and pen do not wait. Why these numbers: the Kanban README.
 */
export const LONG_PRESS_MS = 500;
export const LONG_PRESS_TOLERANCE_PX = 15;

/**
 * Holds back the browser pan under a drag on a surface that also scrolls: while `dragging` holds, the touch's moves
 * are cancelled, so the pan never starts and never cancels the pointer. The listener lives from the press, or from the
 * long press, until that pointer lifts; one left under a touch that only scrolls would hold the scroll back. Each
 * pointer adds its own, so a cancelled finger lifting cannot take it from another finger's press. `also` is the pressed
 * element: a touch keeps sending its moves there even after a redraw takes it out of `el`.
 */
export function holdPan(el: HTMLElement, pointer: number, dragging: () => boolean, also?: EventTarget | null): void {
  const win = el.ownerDocument.defaultView as Window;
  const hold = (e: Event): void => {
    if (dragging()) e.preventDefault();
  };
  const on = [el, ...(also && also !== el ? [also] : [])];
  for (const t of on) t.addEventListener('touchmove', hold, { passive: false });
  const letPan = (e: Event): void => {
    if ((e as PointerEvent).pointerId !== pointer) return;
    for (const t of on) t.removeEventListener('touchmove', hold);
    win.removeEventListener('pointerup', letPan, true);
    win.removeEventListener('pointercancel', letPan, true);
  };
  win.addEventListener('pointerup', letPan, true);
  win.addEventListener('pointercancel', letPan, true);
}
