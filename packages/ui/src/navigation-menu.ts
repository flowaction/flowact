import { BUTTON_CSS } from './button.ts';
import { focusAround, plainPress } from './page.ts';
import { buttonLook, IconPart } from './parts.ts';
import { START_BAR } from './style.ts';
import type { Attrs } from './types.ts';

/** `Icon` is SVG path data or trusted SVG markup as text, and in each framework package also what it draws with. */
export interface NavigationLink<Icon = string> {
  readonly label: string;
  readonly href: string;
  /** What `value` and `onNavigate` call it. The address unless said. */
  readonly value?: string;
  readonly description?: string;
  readonly icon?: Icon;
  readonly target?: string;
}

/** A link, a button that opens a panel, or both side by side. */
export interface NavigationMenuItem<Icon = string> {
  readonly label: string;
  /** What `value`, `onNavigate` and an own panel call it. The address or the label unless said. */
  readonly value?: string;
  readonly href?: string;
  readonly target?: string;
  readonly icon?: Icon;
  readonly disabled?: boolean;
  /** The links of its panel. */
  readonly links?: readonly NavigationLink<Icon>[];
  /** How many columns of links. 1 unless said. */
  readonly columns?: 1 | 2 | 3;
  /** The app draws the panel, or puts more into it than `links`. */
  readonly panel?: boolean;
}

export interface NavigationMenuMessages {
  /** The name of the button that opens the panel of an item that is a link too. */
  more: (label: string) => string;
}

/** The pages of a site or an app, in a row whose panels open on hover, on a press and from the keyboard. */
export interface NavigationMenuProps<Icon = string> {
  items: readonly NavigationMenuItem<Icon>[];
  /** The accessible name of the navigation. */
  label: string;
  /** The page the app is on. */
  value?: string | null;
  /** Runs on a plain press. Call `event.preventDefault()` and hand the address to a router. */
  onNavigate?: (value: string, event: Event) => void;
  orientation?: 'horizontal' | 'vertical';
  /** Below this window width in px the row becomes a column whose panels unfold in place. 640 unless said, 0 for never. */
  collapseBelow?: number;
  /** `false` opens panels on a press alone. */
  openOnHover?: boolean;
  /** Milliseconds the pointer rests on a button before its panel opens. */
  delay?: number;
  closeDelay?: number;
  /** Where the panel stands along its button. */
  align?: 'start' | 'center' | 'end';
  /** A line under the open item, or the current one. */
  indicator?: boolean;
  messages?: Partial<NavigationMenuMessages>;
}

export const NAVIGATION_MESSAGES: NavigationMenuMessages = { more: (label) => `More in ${label}` };

export const NAVIGATION_CLASS = {
  root: 'fs-nav',
  list: 'fs-nav-list',
  item: 'fs-nav-item',
  trigger: 'fs-btn fs-nav-top',
  chevron: 'fs-nav-chev',
  viewport: 'fs-pop fs-nav-view',
  content: 'fs-nav-panel',
  body: 'fs-nav-body',
  links: 'fs-nav-links',
  link: 'fs-nav-link',
  text: 'fs-nav-text',
  description: 'fs-nav-desc',
  indicator: 'fs-nav-line',
  fold: 'fs-nav-fold',
} as const;

// The library puts the open panel into one viewport and measures it: `--viewport-width`, `--viewport-height`,
// `--available-height` and `--active-item-*`, with `data-motion` for the way a panel goes when another takes over.
const CSS =
  '.fs-nav{position:relative;box-sizing:border-box;max-width:100%;color:var(--fs-fg);font-size:var(--fs-control-font-size)}.fs-nav :is(ul){margin:0;padding:0;list-style:none}.fs-nav-list{display:flex;align-items:center;gap:4px}.fs-nav-item{display:flex;min-width:0}' +
  'a.fs-nav-top{text-decoration:none}.fs-nav-top[aria-expanded="true"]{--_bg:var(--fs-item-active-bg)}.fs-nav-top:is([aria-current],:has(+ [aria-current="true"],+ .fs-nav-fold > [aria-current])){--_bg:var(--fs-selected-bg);--_fg:var(--fs-selected-fg)}.fs-nav-top[aria-disabled="true"]{opacity:.5;cursor:not-allowed}.fs-nav-chev{display:inline-flex;--fs-icon-size:14px;transition:rotate var(--fs-duration) var(--fs-ease)}[aria-expanded="true"] > .fs-nav-chev,[open] > summary > .fs-nav-chev{rotate:180deg}' +
  '.fs-nav-view{--_room:var(--available-height,100dvh);box-sizing:border-box;width:var(--viewport-width);height:var(--viewport-height);max-width:calc(100vw - 16px);overflow:hidden;transition:width 200ms var(--fs-ease),height 200ms var(--fs-ease),left 200ms var(--fs-ease),top 200ms var(--fs-ease),opacity 150ms}.fs-nav-view:is([data-starting-style],[data-ending-style]){opacity:0}' +
  '.fs-nav-panel{position:absolute;inset-block-start:0;inset-inline-start:0;box-sizing:border-box;width:max-content;max-width:calc(100vw - 18px);max-height:var(--_room);overflow-y:auto;transition:translate 200ms var(--fs-ease),opacity 200ms}.fs-nav-panel:is([data-motion="from-end"][data-starting-style],[data-motion="to-end"][data-ending-style]){translate:48px 0;opacity:0}.fs-nav-panel:is([data-motion="from-start"][data-starting-style],[data-motion="to-start"][data-ending-style]){translate:-48px 0;opacity:0}' +
  '.fs-nav-panel:dir(rtl):is([data-motion="from-end"][data-starting-style],[data-motion="to-end"][data-ending-style]){translate:-48px 0}.fs-nav-panel:dir(rtl):is([data-motion="from-start"][data-starting-style],[data-motion="to-start"][data-ending-style]){translate:48px 0}' +
  '.fs-nav-body{box-sizing:border-box;padding:8px}.fs-nav-links{display:grid;gap:2px;grid-template-columns:minmax(0,1fr);width:min(280px,calc(100vw - 40px))}.fs-nav-links[data-columns="2"]{grid-template-columns:repeat(2,minmax(0,1fr));width:min(520px,calc(100vw - 40px))}.fs-nav-links[data-columns="3"]{grid-template-columns:repeat(3,minmax(0,1fr));width:min(760px,calc(100vw - 40px))}' +
  '.fs-nav-link{display:flex;align-items:flex-start;gap:10px;box-sizing:border-box;padding:8px 10px;border-radius:var(--fs-radius-item);color:var(--fs-fg);line-height:1.35;text-decoration:none;outline:none}.fs-nav-link:hover{background:var(--fs-item-active-bg)}.fs-nav-link:focus-visible{box-shadow:var(--fs-focus-ring)}.fs-nav-link[aria-current="page"]{background:var(--fs-selected-bg);color:var(--fs-selected-fg)}.fs-nav-link > .fs-icon{margin-block-start:1px;color:var(--fs-muted-fg)}' +
  `.fs-nav-link[aria-current="page"]{position:relative}.fs-nav-link[aria-current="page"]::after${START_BAR}` +
  // Items under one another are rows, so the line is at their start edge.
  `.fs-nav:is([data-orientation="vertical"],.is-narrow) .fs-nav-top[aria-current="page"]::after${START_BAR}.fs-nav:is([data-orientation="vertical"],.is-narrow) .fs-nav-top[aria-current="page"]::after{height:auto}` +
  // With `indicator`, and no panel open, the moving line already stands at the current item.
  '.fs-nav:has(.fs-nav-line[data-visible]):not(:has([aria-expanded="true"])) .fs-nav-top::after{display:none}' +
  '.fs-nav-text{display:grid;gap:2px;min-width:0;font-weight:500}.fs-nav-desc{color:var(--fs-muted-fg);font-size:12px;font-weight:400;line-height:1.4}' +
  '.fs-nav-line{position:absolute;left:var(--active-item-left);bottom:-4px;width:var(--active-item-width);height:2px;border-radius:1px;background:var(--fs-primary);opacity:0;pointer-events:none;transition:left 200ms var(--fs-ease),width 200ms var(--fs-ease),opacity 200ms}.fs-nav-line[data-visible]{opacity:1}.fs-nav-line[data-orientation="vertical"]{left:-4px;top:var(--active-item-top);bottom:auto;width:2px;height:var(--active-item-height)}' +
  '.fs-nav[data-orientation="vertical"] .fs-nav-list{flex-direction:column;align-items:stretch}.fs-nav[data-orientation="vertical"] .fs-nav-item > .fs-nav-top:first-child{flex:1;justify-content:flex-start}.fs-nav[data-orientation="vertical"]:not(.is-narrow) .fs-nav-chev{margin-inline-start:auto;rotate:-90deg}.fs-nav[data-orientation="vertical"]:not(.is-narrow) .fs-nav-chev:dir(rtl){rotate:90deg}' +
  // The button beside an item that is a link too: its mark stands where the others have theirs, close to the text.
  '.fs-nav .fs-nav-top[data-icon]{width:auto;padding-inline:3px var(--_px)}.fs-nav-item > .fs-nav-top:has(+ .fs-nav-top){padding-inline-end:3px}' +
  // Narrow: the panels unfold where they are.
  '.fs-nav.is-narrow{width:100%}.fs-nav.is-narrow .fs-nav-item{flex-wrap:wrap}.fs-nav-fold{flex:1 1 100%;min-width:0}.fs-nav-fold > summary{display:flex;list-style:none;box-sizing:border-box;width:100%;justify-content:flex-start}.fs-nav-fold > summary::-webkit-details-marker{display:none}.fs-nav.is-narrow .fs-nav-fold > summary > .fs-nav-chev{margin-inline-start:auto;rotate:none}.fs-nav.is-narrow .fs-nav-fold[open] > summary > .fs-nav-chev{rotate:180deg}'+
  // An item that is a link too: its fold starts on the row of the link, and only what it draws takes presses.
  '.fs-nav.is-narrow .fs-nav-top + .fs-nav-fold{margin-block-start:calc(var(--fs-control-md) * -1);pointer-events:none}.fs-nav.is-narrow .fs-nav-top + .fs-nav-fold > *{pointer-events:auto}.fs-nav.is-narrow .fs-nav-top + .fs-nav-fold > summary{width:max-content;margin-inline-start:auto}.fs-nav.is-narrow .fs-nav-links{width:auto;grid-template-columns:minmax(0,1fr)}.fs-nav.is-narrow .fs-nav-body{padding:4px 0 4px;padding-inline-start:12px}' +
  '@media (prefers-reduced-motion:reduce){.fs-nav-view,.fs-nav-panel,.fs-nav-line,.fs-nav-chev{transition:none}}@media (forced-colors:active){.fs-nav-link[aria-current="page"],.fs-nav-top[aria-current]{outline:2px solid Highlight;outline-offset:-2px}.fs-nav-line{background:Highlight}}';

export const NAVIGATION_STYLE: readonly string[] = [BUTTON_CSS, ...IconPart.css, CSS];

/** What every link and button of the row carries, besides its class. */
export const navigationTop: Attrs = buttonLook({ variant: 'ghost' });
export const navigationKey = (item: { value?: string | undefined; href?: string | undefined; label?: string | undefined }): string => item.value ?? item.href ?? item.label ?? '';
export const hasPanel = (item: NavigationMenuItem<unknown>): boolean => !item.disabled && (item.panel === true || item.links !== undefined);

/** What the button of a panel carries when the page the app is on is one of its links: the panel is closed most of the time. */
export const holdsPage = (item: NavigationMenuItem<unknown>, value: string | null | undefined): Attrs => ({ 'aria-current': item.links?.some((link) => navigationKey(link) === value) ? 'true' : undefined });

/** Leaves a press that opens a new tab to the browser, and closes the fold it was in on a narrow screen. */
export function navigate(event: Event, value: string, onNavigate: ((value: string, event: Event) => void) | undefined): void {
  if (!plainPress(event)) return;
  const fold = (event.target as Element | null)?.closest?.<HTMLDetailsElement>('.fs-nav-fold');
  onNavigate?.(value, event);
  if (!fold) return;
  const [now] = focusAround(fold);
  // WebKit does not focus a link that was clicked, so nothing has the focus then.
  if (!now || now === fold.ownerDocument.body || fold.contains(now)) fold.querySelector('summary')?.focus();
  fold.open = false;
}
