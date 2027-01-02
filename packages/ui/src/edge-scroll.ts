// A drag that rests near the edge of what scrolls around it scrolls that.

/** How near the edge it starts, and how far each frame goes. */
const EDGE = 40;
const STEP = 10;

/** Runs until the function it gives is called. `y` is where the pointer is in the window, and `scrolled` runs after every step. */
export function edgeScroll(root: HTMLElement, y: () => number, scrolled: () => void): () => void {
  const doc = root.ownerDocument;
  const view = doc.defaultView as Window;
  let pane: Element = doc.scrollingElement ?? doc.documentElement;
  for (let el = root.parentElement; el; el = el.parentElement)
    if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(view.getComputedStyle(el).overflowY)) {
      pane = el;
      break;
    }
  let frame = 0;
  const roll = () => {
    const page = pane === doc.scrollingElement;
    const rect = pane.getBoundingClientRect();
    const [top, bottom] = page ? [0, view.innerHeight] : [Math.max(rect.top, 0), Math.min(rect.bottom, view.innerHeight)];
    const by = y() < top + EDGE ? -STEP : y() > bottom - EDGE ? STEP : 0;
    const was = pane.scrollTop;
    if (by) pane.scrollTop += by;
    frame = view.requestAnimationFrame(roll);
    if (pane.scrollTop !== was) scrolled();
  };
  roll();
  return () => view.cancelAnimationFrame(frame);
}
