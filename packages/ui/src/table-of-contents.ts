// TableOfContents: reads the headings of a page and says which one the reader is at. The links are plain ones, so the
// address, the back button and `scroll-behavior` of the page work as they do for any other.
import { LABEL_MESSAGES } from './labels.ts';
import { plainPress } from './page.ts';
import { adoptWith } from './style.ts';
import type { Attrs } from './types.ts';

export interface ContentsItem {
  /** The `id` of its heading. */
  readonly id: string;
  readonly label: string;
  /** 0 is the outermost, and each step sets it further in. 0 unless said. */
  readonly depth?: number;
}
export interface TableOfContentsProps {
  /** The element whose headings are read: a selector or the element. `main` unless said, or the whole page without one. */
  target?: string | HTMLElement;
  /** Which headings, as a selector. `h2, h3` unless said. */
  headings?: string;
  /** The rows, when the app knows them. Then a server can draw them too, and no heading is read. */
  items?: readonly ContentsItem[];
  /** How far from the top a heading counts as reached, and stops after a press: the height of a header that stays. 0 unless said. */
  offset?: number;
  /** The accessible name. `On this page` unless said. */
  label?: string;
  /** Runs on a plain press. Call `event.preventDefault()` to scroll in the app's own way. */
  onNavigate?: (id: string, event: MouseEvent) => void;
}
export interface ContentsState {
  readonly items: readonly ContentsItem[];
  readonly current: string | undefined;
}
export type ContentsOptions = { readonly [K in 'target' | 'headings' | 'items' | 'offset']?: TableOfContentsProps[K] | undefined };

export const CONTENTS_START: ContentsState = { items: [], current: undefined };
export const CONTENTS_LABEL = LABEL_MESSAGES.contents;
export const CONTENTS_CLASS = { root: 'fs-contents', list: 'fs-contents-list', link: 'fs-contents-link' } as const;
const CSS =
  '.fs-contents{min-width:0;color:var(--fs-muted-fg);font-size:13px;line-height:1.4}.fs-contents-list{display:grid;margin:0;padding:0;border-inline-start:1px solid var(--fs-border);list-style:none}' +
  '.fs-contents-link{display:block;margin-inline-start:-1px;padding:4px 12px;padding-inline-start:calc(12px + 12px * var(--_depth,0));border-inline-start:2px solid transparent;color:inherit;text-decoration:none;overflow-wrap:anywhere}' +
  [1, 2, 3, 4, 5].map((depth) => `.fs-contents-link[data-depth="${depth}"]{--_depth:${depth}}`).join('') +
  '.fs-contents-link:hover{color:var(--fs-fg)}.fs-contents-link:focus-visible{outline:2px solid var(--fs-ring);outline-offset:-2px;border-radius:var(--fs-radius-item)}.fs-contents-link[aria-current]{border-color:var(--fs-primary);color:var(--fs-fg);font-weight:500}' +
  '@media (forced-colors:active){.fs-contents-link[aria-current]{border-color:Highlight}}';
const adopt = adoptWith(CSS);

export const contentsAttrs = (item: ContentsItem, current: string | undefined): Attrs => ({
  href: `#${encodeURIComponent(item.id)}`,
  'data-depth': item.depth ? String(Math.min(item.depth, 5)) : undefined,
  'aria-current': item.id === current ? 'location' : undefined,
});

/** An id for a heading that has none, from its words. */
const idFor = (heading: Element, doc: Document): string => {
  const base = (heading.textContent ?? '').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'section';
  let id = base;
  for (let n = 2; doc.getElementById(id); n++) id = `${base}-${n}`;
  return id;
};

/** Follows the page. `show` gets what to draw, only when it changed. */
export function mountContents(nav: HTMLElement, read: () => ContentsOptions, show: (state: ContentsState) => void): { update(): void; press(id: string): void; stop(): void } {
  adopt(nav);
  const doc = nav.ownerDocument;
  const view = doc.defaultView as Window;
  let state = CONTENTS_START;
  let heads: HTMLElement[] = [];
  /** The one a press went to. The page may be too short to bring it to the top, so it holds until the reader scrolls on. */
  let held: string | undefined;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;

  const put = (next: ContentsState) => {
    if (next.current === state.current && JSON.stringify(next.items) === JSON.stringify(state.items)) return;
    state = next;
    show(state);
  };
  const rootOf = (): Element => {
    const { target } = read();
    return (typeof target === 'object' ? target : doc.querySelector(target ?? 'main')) ?? doc.body;
  };
  /** The box that scrolls the headings, or the page. */
  const scroller = (): Element | undefined => {
    for (let el = heads[0]?.parentElement; el && el !== doc.body && el !== doc.documentElement; el = el.parentElement) if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(view.getComputedStyle(el).overflowY)) return el;
    return undefined;
  };
  const look = () => {
    frame = 0;
    const pane = scroller();
    const page = pane ?? doc.scrollingElement ?? doc.documentElement;
    const top = (pane?.getBoundingClientRect().top ?? 0) + (read().offset ?? 0);
    const end = page.scrollTop > 0 && page.scrollTop + page.clientHeight >= page.scrollHeight - 2;
    // A little below the top, so a heading the page stopped at counts.
    const at = end ? heads.at(-1) : heads.findLast((one) => one.getBoundingClientRect().top <= top + 16);
    put({ ...state, current: held ?? (at ?? heads[0])?.id });
  };
  const later = () => void (frame ||= view.requestAnimationFrame(look));
  const collect = () => {
    const { items, headings = 'h2, h3', offset } = read();
    const found = items ? items.map(({ id }) => doc.getElementById(id)) : [...rootOf().querySelectorAll<HTMLElement>(headings)].filter((one) => !nav.contains(one) && one.checkVisibility() && one.textContent?.trim());
    heads = found.filter((one): one is HTMLElement => one !== null);
    for (const one of heads) {
      one.id ||= idFor(one, doc);
      if (offset !== undefined) one.style.scrollMarginBlockStart = `${offset}px`;
    }
    const level = (one: Element) => Number(one.getAttribute('aria-level') ?? /^h(\d)$/i.exec(one.localName)?.[1] ?? 2);
    const first = Math.min(...heads.map(level));
    put({ items: items ?? heads.map((one) => ({ id: one.id, label: one.textContent!.trim().replace(/\s+/g, ' '), depth: level(one) - first })), current: state.current });
    look();
  };

  const onScroll = () => {
    if (held !== undefined) {
      clearTimeout(quiet);
      quiet = setTimeout(() => (held = undefined), 150);
    }
    later();
  };
  /** The reader took over, also halfway through a smooth scroll. */
  const onHand = () => (held = undefined);
  let waiting = 0;
  const changed = new MutationObserver((all) => {
    if (all.every((one) => nav.contains(one.target))) return;
    view.cancelAnimationFrame(waiting);
    waiting = view.requestAnimationFrame(collect);
  });
  changed.observe(doc.body, { childList: true, subtree: true, characterData: true });
  // Captured, since a scroll inside a box does not bubble.
  doc.addEventListener('scroll', onScroll, { capture: true, passive: true });
  for (const hand of ['wheel', 'touchmove'] as const) doc.addEventListener(hand, onHand, { capture: true, passive: true });
  view.addEventListener('resize', later);
  collect();
  return {
    update: collect,
    press(id) {
      held = id;
      clearTimeout(quiet);
      quiet = setTimeout(() => (held = undefined), 150);
      put({ ...state, current: id });
    },
    stop() {
      clearTimeout(quiet);
      changed.disconnect();
      view.cancelAnimationFrame(frame);
      view.cancelAnimationFrame(waiting);
      doc.removeEventListener('scroll', onScroll, true);
      for (const hand of ['wheel', 'touchmove'] as const) doc.removeEventListener(hand, onHand, true);
      view.removeEventListener('resize', later);
    },
  };
}

/** A press on a row. One that opens a new tab stays the browser's. */
export function pressContents(id: string, event: MouseEvent, onNavigate: TableOfContentsProps['onNavigate'], press: (id: string) => void): void {
  if (!plainPress(event)) return;
  onNavigate?.(id, event);
  press(id);
}
