/** Event `@flowact/theme` sends from a root after it changes the tokens under it. It bubbles. */
export const THEME_CHANGE = 'fs-themechange';

/** `--fs-density` on `el` as a number: the factor for row, slot, and card heights. 1 when unset or not positive. */
export function readDensity(el: Element): number {
  const value = parseFloat(el.ownerDocument.defaultView?.getComputedStyle(el).getPropertyValue('--fs-density') ?? '');
  return value > 0 ? value : 1;
}

/** Calls `fn` when a theme change is sent from `el` or one of its ancestors. Returns the function that stops it. */
export function onThemeChange(el: Element, fn: () => void): () => void {
  const doc = el.ownerDocument;
  const listener = (event: Event): void => {
    if (event.target instanceof Node && event.target.contains(el)) fn();
  };
  doc.addEventListener(THEME_CHANGE, listener);
  return () => doc.removeEventListener(THEME_CHANGE, listener);
}
