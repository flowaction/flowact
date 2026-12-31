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
