// Pagination: the texts and the look. The page range, the keys and the focus belong to the behaviour library.
import { plainPress } from './page.ts';
import { buttonLook } from './parts.ts';
import type { Attrs, ButtonSize } from './types.ts';

/** Every word a Pagination puts on screen or in the accessibility tree by itself. */
export interface PaginationMessages {
  /** Name of the landmark. An `aria-label` on the component wins. */
  label: string;
  page: (page: number) => string;
  first: string;
  /** Name of the button. `previousText` is what shows, and has to be part of it. */
  previous: string;
  previousText: string;
  next: string;
  nextText: string;
  last: string;
  /** Read out after the page changed. */
  status: (page: number, pageCount: number) => string;
}

export const PAGINATION_MESSAGES: PaginationMessages = {
  label: 'Pagination',
  page: (page) => `Page ${page}`,
  first: 'First page',
  previous: 'Previous page',
  previousText: 'Previous',
  next: 'Next page',
  nextText: 'Next',
  last: 'Last page',
  status: (page, pageCount) => `Page ${page} of ${pageCount}`,
};

export interface PaginationProps {
  /** The current page, from 1. Leave it out to let the component keep it, from `defaultPage`. */
  page?: number;
  defaultPage?: number;
  /** How many items there are, with `pageSize`. Or give `pageCount`. */
  total?: number;
  /** Default: 10. */
  pageSize?: number;
  pageCount?: number;
  /** Pages on each side of the current one. Default: 1. */
  siblings?: number;
  /** Pages that always show at each end. Default: 1. */
  boundaries?: number;
  /** Adds the buttons to the first and the last page. */
  showEnds?: boolean;
  /** Leaves the words out of the previous and next buttons. Their names stay. */
  iconOnly?: boolean;
  /** The address of a page. With it the pages are links, without it buttons. */
  getHref?: (page: number) => string;
  /** Runs on a plain press of a page that has an address. Call `event.preventDefault()` and hand the address to a router. */
  onNavigate?: (page: number, event: Event) => void;
  size?: ButtonSize;
  disabled?: boolean;
  messages?: Partial<PaginationMessages>;
}

export const pageCountOf = (props: Pick<PaginationProps, 'pageCount' | 'total' | 'pageSize'>): number => Math.max(1, Math.floor(props.pageCount ?? Math.ceil((props.total ?? 0) / Math.max(1, props.pageSize ?? 10))));
const handled = new WeakSet<Event>();
/** Hands the press of a link that changed the page to the app. */
export function goPage(page: number, event: Event | undefined, onNavigate: PaginationProps['onNavigate']): void {
  if (!event || handled.has(event) || !plainPress(event) || !(event.target as Element | null)?.closest?.('a[href]')) return;
  handled.add(event);
  onNavigate?.(page, event);
}
/** The same for the page the reader is on, which changes nothing: without it the browser would load the page again. Belongs on the landmark. */
export function pressPages(event: Event, page: number, onNavigate: PaginationProps['onNavigate']): void {
  if (!event.defaultPrevented && (event.target as Element | null)?.closest?.('[aria-current="page"]')) goPage(page, event, onNavigate);
}
/** The attributes of a page or a step. */
export const pageLook = (size: ButtonSize | undefined, icon: boolean): Attrs => ({ ...buttonLook({ variant: 'ghost', ...(size && { size }) }), 'data-icon': icon || undefined });
export const PAGE_CLASS = 'fs-btn fs-page';

export const PAGINATION_CSS: string =
  '.fs-pages{display:block;max-width:100%}.fs-pages-list{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin:0;padding:0;list-style:none}.fs-pages-list > li{display:inline-flex}' +
  '.fs-page{font-variant-numeric:tabular-nums;text-decoration:none}.fs-page:not([data-icon],.fs-page-step){--_px:6px}' +
  '.fs-page[aria-current="page"]{--_bg:var(--fs-selected-bg);--_fg:var(--fs-selected-fg);--_bd:var(--fs-border-strong);font-weight:600}' +
  '.fs-page[aria-disabled="true"],.fs-page:disabled{opacity:.5;cursor:not-allowed}.fs-page[aria-disabled="true"]::before{display:none}' +
  '.fs-page-gap{display:inline-flex;align-items:center;justify-content:center;min-width:24px;color:var(--fs-muted-fg)}' +
  '.fs-page-end{display:inline-flex}.fs-page-end > :not(:first-child){margin-inline-start:-11px}.fs-page > span:not(.fs-page-text){display:inline-flex}' +
  '.fs-pages-status{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}' +
  '@media (forced-colors:active){.fs-page[aria-current="page"]{forced-color-adjust:none;background:Highlight;color:HighlightText}}';
