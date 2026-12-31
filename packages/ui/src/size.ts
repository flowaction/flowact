/** The border box of an element, in px. */
export interface ElementSize {
  readonly width: number;
  readonly height: number;
}

/** Calls `changed` with the size of `el`, once it is known and whenever it is another. Gives the way to stop. */
export function watchSize(el: Element, changed: (size: ElementSize) => void): () => void {
  let last: ElementSize | undefined;
  const seen = new ResizeObserver(() => {
    const { width, height } = el.getBoundingClientRect();
    if (last?.width === width && last.height === height) return;
    last = { width, height };
    changed(last);
  });
  seen.observe(el, { box: 'border-box' });
  return () => seen.disconnect();
}

/** What an element's ref calls: it follows the size of the element it was given last, and says undefined once that is gone. */
export function sizeRef(changed: (size: ElementSize | undefined) => void): (el: Element | null) => () => void {
  let at: Element | null = null;
  let stop = () => {};
  const leave = () => {
    if (!at) return;
    at = null;
    stop();
    changed(undefined);
  };
  return (el) => {
    if (el !== at) {
      leave();
      at = el;
      if (el) stop = watchSize(el, changed);
    }
    return leave;
  };
}
