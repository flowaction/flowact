import { safeHref } from './safe-href.ts';
import { TABS_CSS } from '@flowact/ui-css';
import { IconPart } from './parts.ts';
import { adoptWith } from './style.ts';
import type { Attrs } from './types.ts';

/** `Icon` is SVG path data or trusted SVG markup as text, and in each framework package also what it draws with. */
export interface TabItem<Icon = string> {
  readonly value: string;
  readonly label: string;
  readonly icon?: Icon;
  readonly count?: number | string;
  readonly disabled?: boolean;
}

interface TabsLook {
  /** Without one the theme decides. */
  variant?: 'pill' | 'underline';
  size?: 'sm' | 'md';
}

export interface TabsProps<Icon = string> extends TabsLook {
  items: readonly TabItem<Icon>[];
  /** The accessible name of the row of tabs. */
  label: string;
  value?: string | null;
  /** The first tab that can be chosen, unless said. */
  defaultValue?: string;
  onChange?: (value: string) => void;
  orientation?: 'horizontal' | 'vertical';
  /** `manual` waits for Enter or Space, for a panel that takes time to load. */
  activation?: 'automatic' | 'manual';
  /** Keeps the panels nobody sees in the page, so what was typed in them stays. */
  keepMounted?: boolean;
  /** Whether the arrow keys go from the last tab to the first. True unless said. */
  loop?: boolean;
}

export interface TabNavItem<Icon = string> extends TabItem<Icon> {
  readonly href: string;
}

/** Tabs that change the address: links in a `nav`, without the tab roles. */
export interface TabNavProps<Icon = string> extends TabsLook {
  items: readonly TabNavItem<Icon>[];
  label: string;
  /** The page the app is on. */
  value: string | null;
  /** Runs on a plain press. Call `event.preventDefault()` and hand the address to a router. */
  onNavigate?: (value: string, event: MouseEvent) => void;
}

const OWN_CSS =
  '.fs-tabs-root{display:flex;flex-direction:column;align-items:flex-start;gap:12px;min-width:0;max-width:100%;color:var(--fs-fg)}.fs-tabs-root > .fs-tab-panel{box-sizing:border-box;width:100%;min-width:0;outline:none}.fs-tab-panel:focus-visible{border-radius:var(--fs-radius-control);box-shadow:var(--fs-focus-ring)}.fs-tab-panel[hidden]{display:none}' +
  '.fs-tabs{box-sizing:border-box;scrollbar-width:thin}.fs-tabs[data-size="sm"]{--fs-tab-h:24px}.fs-tabs[data-size="sm"] > .fs-tab{padding:0 8px}a.fs-tab{text-decoration:none}' +
  // The row scrolls, so a ring outside a tab would be cut off.
  '.fs-tabs > .fs-tab:focus-visible{outline:2px solid var(--fs-ring);outline-offset:-2px;box-shadow:none}.fs-tab[aria-disabled="true"]{opacity:.5;cursor:not-allowed}.fs-tab[aria-disabled="true"]::before{display:none}' +
  '.fs-tab[aria-current="page"]{background:var(--fs-tab-active-bg);color:var(--fs-tab-active-fg);box-shadow:var(--fs-tab-active-shadow)}.fs-tab[aria-current="page"]::after{opacity:1}' +
  '.fs-tabs[data-variant="pill"]{--fs-tab-list-bg:var(--fs-muted);--fs-tab-list-pad:3px;--fs-tab-list-shadow:0 0 #0000;--fs-tab-indicator:0px;--fs-tab-active-bg:var(--fs-bg);--fs-tab-active-fg:var(--fs-fg);--fs-tab-active-shadow:0 1px 2px #0000001a;--fs-radius-tab-list:var(--fs-radius-control);--fs-radius-tab:max(0px,calc(var(--fs-radius-control) - 2px))}' +
  '.fs-tabs[data-variant="underline"]{--fs-tab-list-bg:transparent;--fs-tab-list-pad:0;--fs-tab-list-shadow:inset 0 -1px var(--fs-border);--fs-tab-indicator:2px;--fs-tab-active-bg:transparent;--fs-tab-active-fg:var(--fs-fg);--fs-tab-active-shadow:0 0 #0000;--fs-radius-tab-list:0;--fs-radius-tab:0}' +
  '.fs-tabs-side{flex-direction:row}.fs-tabs[aria-orientation="vertical"]{flex:none;flex-direction:column;align-items:stretch;max-width:50%}.fs-tabs[aria-orientation="vertical"] > .fs-tab::after{inset:6px auto 6px 0;width:var(--fs-tab-indicator);height:auto}.fs-tabs[aria-orientation="vertical"] > .fs-tab:dir(rtl)::after{inset:6px 0 6px auto}.fs-tabs-side > .fs-tab-panel{flex:1;width:auto}.fs-tabs[aria-orientation="vertical"][data-variant="underline"]{--fs-tab-list-shadow:0 0 #0000;border-inline-start:1px solid var(--fs-border)}' +
  '@media (forced-colors:active){.fs-tab[aria-current="page"]{forced-color-adjust:none;background:Highlight;color:HighlightText}}';

export const TABS_STYLE: readonly string[] = [TABS_CSS, ...IconPart.css, OWN_CSS];

export const tabsClass = (orientation: TabsProps['orientation']): string => (orientation === 'vertical' ? 'fs-tabs-root fs-tabs-side' : 'fs-tabs-root');
export const tabsAttrs = (props: TabsLook & { label: string }): Attrs => ({ 'aria-label': props.label, 'data-variant': props.variant, 'data-size': props.size === 'md' ? undefined : props.size });

export const tabLinkAttrs = (item: TabNavItem<unknown>, value: string | null): Attrs => ({
  // A link without an address is not a link to the browser, so the role says it is one that is off.
  ...(item.disabled ? { role: 'link', 'aria-disabled': 'true' } : { href: safeHref(item.href) }),
  'aria-current': item.value === value ? 'page' : undefined,
});

/** Leaves a press that opens a new tab or window to the browser. */
export function pressTabLink(event: MouseEvent, item: TabNavItem<unknown>, onNavigate: TabNavProps['onNavigate']): void {
  if (item.disabled || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  onNavigate?.(item.value, event);
}

/** Adopts the rules and keeps the current link or tab of a narrow row in sight, without scrolling the page. */
export function mountTabNav(nav: HTMLElement): () => void {
  adoptWith(...TABS_STYLE)(nav);
  const show = () => {
    const link = nav.querySelector('[aria-current],[aria-selected="true"]')?.getBoundingClientRect();
    if (!link) return;
    const box = nav.getBoundingClientRect();
    if (link.left < box.left) nav.scrollLeft += link.left - box.left;
    else if (link.right > box.right) nav.scrollLeft += link.right - box.right;
  };
  const moving = new MutationObserver(show);
  moving.observe(nav, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current', 'aria-selected'] });
  show();
  return () => moving.disconnect();
}
