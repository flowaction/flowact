import { adoptWith } from './style.ts';
import type { Attrs } from './types.ts';

export interface ScrollAreaProps {
  /** Which ways it scrolls. `vertical` unless said. */
  axis?: 'vertical' | 'horizontal' | 'both';
  /** `hover` unless said: under the pointer and while scrolling. `auto` whenever there is more to see. `native` keeps the browser's own. */
  scrollbars?: 'hover' | 'scroll' | 'auto' | 'always' | 'native';
  /** Milliseconds a scrollbar stays with `hover` and `scroll`. */
  hideDelay?: number;
  /** Starts at the end and stays there while content is added, until the reader scrolls away. */
  stickToEnd?: boolean;
  /** Fades the edges behind which there is more. */
  fade?: boolean;
  /** The accessible name of the part that scrolls. */
  label?: string;
}

// The library scrolls natively, sizes and moves the thumb, and says when a scrollbar shows in `data-visible` and how
// far the content reaches past each edge in `--scroll-area-overflow-*`. Only these rules read them.
const CSS =
  // The element Angular puts around it. A style attribute there would break a strict content security policy.
  'fs-scroll-area{display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden}fs-scroll-area > .fs-scroll{flex:1 1 auto}' +
  '.fs-scroll{position:relative;display:flex;flex-direction:column;box-sizing:border-box;min-width:0;min-height:0;overflow:hidden}.fs-scroll-view{flex:1 1 auto;box-sizing:border-box;width:100%;min-height:0;border-radius:inherit;outline:none}.fs-scroll-view:focus-visible{box-shadow:inset 0 0 0 2px var(--fs-ring)}' +
  '.fs-scroll-bar{display:flex;box-sizing:border-box;padding:2px;opacity:0;transition:opacity var(--fs-duration) var(--fs-ease);touch-action:none;user-select:none}.fs-scroll-bar[data-visible]{opacity:1}.fs-scroll-bar[data-orientation="vertical"]{width:10px}.fs-scroll-bar[data-orientation="horizontal"]{height:10px;flex-direction:column}' +
  '.fs-scroll-thumb{border-radius:4px;background:var(--fs-border-strong)}.fs-scroll-bar[data-orientation="vertical"] > .fs-scroll-thumb{width:100%}.fs-scroll-bar[data-orientation="horizontal"] > .fs-scroll-thumb{height:100%}.fs-scroll-thumb:is(:hover,:active){background:var(--fs-muted-fg)}' +
  '.fs-scroll[data-fade] > .fs-scroll-view{--_t:min(24px,var(--_y0));--_b:min(24px,var(--_y1));--_l:min(24px,var(--_x0));--_r:min(24px,var(--_x1));mask-image:linear-gradient(to bottom,transparent,#000 var(--_t),#000 calc(100% - var(--_b)),transparent),linear-gradient(to right,transparent,#000 var(--_l),#000 calc(100% - var(--_r)),transparent);mask-composite:intersect}' +
  '.fs-scroll[data-fade]{--_y0:var(--scroll-area-overflow-y-start,0px);--_y1:var(--scroll-area-overflow-y-end,0px);--_x0:var(--scroll-area-overflow-x-start,0px);--_x1:var(--scroll-area-overflow-x-end,0px)}.fs-scroll[data-fade]:dir(rtl){--_x0:var(--scroll-area-overflow-x-end,0px);--_x1:var(--scroll-area-overflow-x-start,0px)}' +
  '@media (prefers-reduced-motion:reduce){.fs-scroll-bar{transition:none}}@media (forced-colors:active){.fs-scroll-thumb{background:ButtonText}}';

export const SCROLL_AREA_STYLE: readonly string[] = [CSS];
export const mountScrollArea = adoptWith(CSS);

export const scrollViewAttrs = (props: { label?: string | undefined }): Attrs => (props.label === undefined ? {} : { role: 'region', 'aria-label': props.label });
/** The scrollbars to draw. None leaves the browser's own. */
export function scrollAxes(props: ScrollAreaProps): readonly ('vertical' | 'horizontal')[] {
  if (props.scrollbars === 'native') return [];
  return props.axis === 'both' ? ['vertical', 'horizontal'] : [props.axis ?? 'vertical'];
}
