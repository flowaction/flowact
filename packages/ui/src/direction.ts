// Writing direction. Every popup of the kit draws where its trigger is, in the browser's top layer, and reads the
// direction the page computed there, so a `dir` attribute reaches all of them. A framework context carries the same
// value for app code, and the page's own `dir` is the default.
export type Dir = 'ltr' | 'rtl';

export interface DirectionProps {
  /** Left out, the part keeps the direction around it. */
  dir?: Dir;
}

/** No box of its own, so a layout around it still lays out what is inside. */
export const DIRECTION_CSS = '.fs-direction{display:contents}';

/** The page's direction, `ltr` where there is no page. */
export const pageDir = (): Dir => (typeof document !== 'undefined' && getComputedStyle(document.documentElement).direction === 'rtl' ? 'rtl' : 'ltr');

/** Calls `changed` when the page's `dir` does. Gives the way to stop. */
export function watchPageDir(changed: () => void): () => void {
  const seen = new MutationObserver(changed);
  seen.observe(document.documentElement, { attributes: true, attributeFilter: ['dir'] });
  return () => seen.disconnect();
}
