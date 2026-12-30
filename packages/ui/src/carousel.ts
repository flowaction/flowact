// Carousel: the texts, the look and what each frame of the layout carries. Scrolling, snapping, dragging, the keys and
// the rotation belong to the behaviour library.
import { BUTTON_CSS } from './button.ts';
import { mountSvg } from './glyph.ts';
import { buttonLook, partAttrs, IconPart, VisuallyHiddenPart, type Gap, type Responsive } from './parts.ts';
import type { Attrs } from './types.ts';

/** Every word a carousel puts into the accessibility tree by itself. */
export interface CarouselMessages {
  /** What kind of thing the whole is, read after its name. */
  carousel: string;
  /** What kind of thing one slide is. */
  slide: string;
  /** Name of a slide without a name of its own. */
  position: (slide: number, count: number) => string;
  previous: string;
  next: string;
  play: string;
  pause: string;
  /** Name of the row of dots. */
  pages: string;
  page: (page: number) => string;
}

export const CAROUSEL_MESSAGES: CarouselMessages = {
  carousel: 'carousel',
  slide: 'slide',
  position: (slide, count) => `${slide} of ${count}`,
  previous: 'Previous slide',
  next: 'Next slide',
  play: 'Start the slide show',
  pause: 'Stop the slide show',
  pages: 'Choose a page',
  page: (page) => `Page ${page}`,
};

export interface CarouselProps<T = unknown> {
  /** One slide each, drawn by the app. */
  items: readonly T[];
  /** The accessible name. */
  label: string;
  /** The accessible name of a slide, instead of its position. */
  itemLabel?: (item: T, index: number) => string;
  /** The current page, from 1. Leave it out to let the component keep it, from `defaultPage`. */
  page?: number;
  defaultPage?: number;
  onPageChange?: (page: number) => void;
  /** Slides in view, one number or one per width of the carousel. */
  perView?: Responsive<1 | 2 | 3 | 4 | 5 | 6>;
  /** Slides a press moves by. `auto` moves by as many as show. 1 unless said. */
  step?: number | 'auto';
  align?: 'start' | 'center' | 'end';
  /** Space between the slides, in steps of 4 px. 4 unless said. */
  gap?: Gap;
  /** `vertical` is as high as `--fs-carousel-height`, 320 px unless the app sets it. */
  orientation?: 'horizontal' | 'vertical';
  loop?: boolean;
  /** Turns the pages by itself, with a button to stop it. It waits under the mouse, stops when the keyboard comes in, and does not start for a reader who asked for less motion. */
  autoplay?: boolean;
  /** Milliseconds each page shows. 5000 unless said. */
  interval?: number;
  /** Where the previous and next buttons stand. */
  arrows?: 'inside' | 'outside' | 'none';
  dots?: boolean;
  /** False leaves only the buttons, the dots and the keys. */
  drag?: boolean;
  messages?: Partial<CarouselMessages>;
}

export const mountPlay: (el: Element | null | undefined) => void = mountSvg('M8 5l11 7l-11 7z');
export const mountPause: (el: Element | null | undefined) => void = mountSvg('M9 5v14M15 5v14');

const VIEWS = [1, 2, 3, 4, 5, 6];
const GAPS = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12];
const ROW = { tag: 'div', class: '', data: ['view', 'gap'] as const, own: [], css: [] };

/** For the row of slides: how many are in view per width, and the space between them. */
export const carouselRow = (props: Pick<CarouselProps, 'perView' | 'gap'>): Attrs => partAttrs<{ view?: CarouselProps['perView']; gap?: Gap }>(ROW, { ...(props.perView !== undefined && { view: props.perView }), ...(props.gap !== undefined && { gap: props.gap }) });
export const ARROW_CLASS = 'fs-btn fs-carousel-arrow';
export const ARROW_LOOK: Attrs = { ...buttonLook({ variant: 'outline', size: 'sm' }), 'data-icon': true };
export const carouselAttrs = (props: Pick<CarouselProps, 'arrows'>): Attrs => ({ 'data-arrows': props.arrows ?? 'inside' });

const OWN_CSS =
  '.fs-carousel{container-type:inline-size;box-sizing:border-box;display:grid;gap:8px;width:100%;min-width:0;color:var(--fs-fg)}.fs-carousel-stage{position:relative;display:grid;grid-template-columns:minmax(0,1fr);align-items:center;min-width:0}' +
  '.fs-carousel-view{grid-area:1/1;min-width:0;border-radius:var(--fs-radius-card);scrollbar-width:none;outline:none}.fs-carousel-view::-webkit-scrollbar{display:none}.fs-carousel-view:focus-visible{outline:2px solid var(--fs-ring);outline-offset:2px}' +
  '.fs-carousel-row{--_n:1;--_g:16px;gap:var(--_g)}.fs-carousel-slide{box-sizing:border-box;flex-basis:calc((100% - (var(--_n) - 1) * var(--_g)) / var(--_n));min-width:0;border-radius:var(--fs-radius-card);overflow:clip}' +
  GAPS.map((g) => `.fs-carousel-row[data-gap="${g}"]{--_g:${g * 4}px}`).join('') +
  VIEWS.map((n) => `.fs-carousel-row[data-view="${n}"]{--_n:${n}}`).join('') +
  Object.entries({ sm: 480, md: 640, lg: 960 })
    .map(([w, px]) => `@container (min-width:${px}px){${VIEWS.map((n) => `.fs-carousel-row[data-view-${w}="${n}"]{--_n:${n}}`).join('')}}`)
    .join('') +
  '.fs-carousel-arrow,.fs-carousel-play{z-index:1;border-radius:50%}.fs-carousel-arrow{grid-area:1/1;justify-self:start;margin-inline:8px}.fs-carousel-arrow.is-next{justify-self:end}.fs-carousel-arrow[aria-disabled="true"]{opacity:.5;cursor:not-allowed}.fs-carousel-arrow[aria-disabled="true"]::before{display:none}.fs-carousel-play{position:absolute;inset-block-start:8px;inset-inline-end:8px}' +
  '.fs-carousel[data-arrows="outside"] > .fs-carousel-stage{grid-template-columns:auto minmax(0,1fr) auto;gap:8px}.fs-carousel[data-arrows="outside"] > .fs-carousel-stage > .fs-carousel-view{grid-area:1/2}.fs-carousel[data-arrows="outside"] > .fs-carousel-stage > .fs-carousel-arrow{grid-area:1/1;margin:0}.fs-carousel[data-arrows="outside"] > .fs-carousel-stage > .is-next{grid-area:1/3}.fs-carousel[data-arrows="outside"] > .fs-carousel-stage > .fs-carousel-play{inset-inline-end:calc(var(--fs-control-sm) + 16px)}' +
  '.fs-carousel.is-vertical .fs-carousel-view{height:var(--fs-carousel-height,320px)}.fs-carousel.is-vertical .fs-carousel-row{height:100%}.fs-carousel.is-vertical .fs-carousel-arrow{justify-self:center;align-self:start;margin:8px}.fs-carousel.is-vertical .fs-carousel-arrow.is-next{align-self:end}.fs-carousel.is-vertical .fs-carousel-arrow > span{rotate:90deg}.fs-carousel.is-vertical .fs-carousel-arrow:dir(rtl) > span{rotate:-90deg}' +
  '.fs-carousel.is-vertical[data-arrows="outside"] > .fs-carousel-stage{grid-template-columns:minmax(0,1fr)}.fs-carousel.is-vertical[data-arrows="outside"] > .fs-carousel-stage > .fs-carousel-arrow{grid-area:1/1;margin:0}.fs-carousel.is-vertical[data-arrows="outside"] > .fs-carousel-stage > .fs-carousel-view{grid-area:2/1}.fs-carousel.is-vertical[data-arrows="outside"] > .fs-carousel-stage > .is-next{grid-area:3/1}.fs-carousel.is-vertical[data-arrows="outside"] > .fs-carousel-stage > .fs-carousel-play{inset-block-start:0;inset-inline-end:0}' +
  '.fs-carousel-dots{display:flex;flex-wrap:wrap;justify-content:center;min-height:24px}.fs-carousel-dot{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;margin:0;padding:0;border:0;border-radius:99px;background:none;cursor:pointer;outline:none}.fs-carousel-dot[hidden]{display:none}.fs-carousel-dot::before{content:"";width:8px;height:8px;border-radius:99px;background:var(--fs-border-strong);transition:width var(--fs-duration) var(--fs-ease)}.fs-carousel-dot:hover::before{background:var(--fs-fg)}.fs-carousel-dot[aria-selected="true"]::before{width:18px;background:var(--fs-primary)}.fs-carousel-dot:focus-visible{outline:2px solid var(--fs-ring);outline-offset:-1px}' +
  '@media (prefers-reduced-motion:reduce){.fs-carousel-dot::before{transition:none}}@media (forced-colors:active){.fs-carousel-dot::before{forced-color-adjust:none;background:CanvasText}.fs-carousel-dot[aria-selected="true"]::before{background:Highlight}}';

export const CAROUSEL_STYLE: readonly string[] = [BUTTON_CSS, ...IconPart.css, ...VisuallyHiddenPart.css, OWN_CSS];
export const carouselClass = (orientation: CarouselProps['orientation']): string => (orientation === 'vertical' ? 'fs-carousel is-vertical' : 'fs-carousel');
