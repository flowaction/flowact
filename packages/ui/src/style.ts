// What the kit draws with. Apart from one rule for the height of an open list, the classes and the rules are the ones
// the schedule views already use, so one change in @flowact/ui-css moves the basic UI and the Gantt together.
import { adoptStyle, BASE_CSS, FIELD_CSS, MENU_CSS, SURFACE_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { ICON_STYLE, icon, type DrawnIcon } from './icons.ts';

/** The `@flowact/ui-css` class of each part, in one place, so the four framework packages cannot drift apart. */
export const CLASS = {
  button: 'fs-btn',
  selectRoot: 'fs-select-root',
  select: 'fs-field fs-select',
  chevron: 'fs-select-chev',
  list: 'fs-pop fs-pop-menu fs-menu fs-select-list',
  option: 'fs-item',
  optionLabel: 'fs-item-label',
  optionEnd: 'fs-item-end',
  dialog: 'fs-dialog fs-dialog-layer',
  title: 'fs-card-title',
} as const;

/**
 * Keeps an open list inside the screen and scrolls the rest. The behaviour library writes the room it measured to
 * `--available-height`; this is the one place that reads it, so another library changes one line.
 */
const LIST_CSS = '.fs-select-list{box-sizing:border-box;max-height:var(--available-height,none);overflow-y:auto}';

/** The line at the start edge of the chosen one of several rows, for the `::after` of the row. It stays clear of round corners. */
export const START_BAR = '{content:"";position:absolute;inset-block:clamp(6px,var(--fs-radius-item),30%);inset-inline-start:clamp(0px,calc(var(--fs-radius-item) - 10px),3px);width:var(--fs-selected-bar);border-radius:1px;background:var(--fs-selection-line,var(--fs-primary));pointer-events:none}';

/** The box of an icon. Most components draw one, so it is not left to Icon alone. */
export const ICON_SLOT_CSS = '.fs-icon-slot{display:inline-flex}.fs-icon.fs-icon-slot > svg{width:100%;height:100%}.fs-icon-slot[data-size="sm"]{--fs-icon-size:14px}.fs-icon-slot[data-size="lg"]{--fs-icon-size:20px}.fs-icon-slot[data-size="xl"]{--fs-icon-size:24px}.fs-icon-slot[data-flip]:dir(rtl){scale:-1 1}';
/** An error of more than one line keeps its mark at the first, in a Field and under a control that shows its own. */
const ERROR_CSS = '.fs-help.is-error{align-items:flex-start}';

const GROUPS = [BASE_CSS, FIELD_CSS, MENU_CSS, SURFACE_CSS, LIST_CSS, ICON_STYLE, ICON_SLOT_CSS, ERROR_CSS];

/**
 * The page in the font of its preset: the views read `--fs-font` themselves, the kit takes the font of the text around
 * it. A font the page gives `html` or `body` wins, except one on `html` in a cascade layer, which any rule outside a
 * layer beats: a preset replaces that one. Without a preset the token is not set, and `revert-layer` leaves it alone.
 */
const PAGE_FONT_CSS = ':where(:root){font-family:var(--fs-font,revert-layer)}';

/**
 * Puts the primitive rules where `el` lives, its shadow root or its document, once per root, and the default tokens on
 * the document, since they match `:root`. A theme preset wins over the defaults, so a themed page is unaffected.
 * `el` may be null, so a framework can hand this to a ref straight.
 */
export function adoptUiStyle(el: Element | null | undefined): void {
  if (!el) return;
  adoptStyle(el.ownerDocument.documentElement, TOKENS_CSS);
  adoptStyle(el.ownerDocument.documentElement, PAGE_FONT_CSS);
  for (const css of GROUPS) adoptStyle(el, css);
}

const adopters = new Map<string, (el: Element | null | undefined) => void>();
/** `adoptUiStyle` plus a component's own rules, as one stable function a ref can hold. */
export function adoptWith(...css: readonly string[]): (el: Element | null | undefined) => void {
  const key = css.join('');
  let adopt = adopters.get(key);
  if (!adopt)
    adopters.set(
      key,
      (adopt = (el) => {
        if (!el) return;
        adoptUiStyle(el);
        for (const one of css) adoptStyle(el, one);
      }),
    );
  return adopt;
}

/**
 * For an overlay that other overlays open from. In WebKit, a popup anchored inside an anchored popup is placed as if the
 * outer one had turned to its other side, even when it did not. A transition time, here of no property, makes the
 * library place the outer one by script.
 */
export const heldByScript = (selector: string): string => `@supports (font:-apple-system-body){${selector}{transition:none 1ms}}`;

/**
 * A ref that fills its element with one decorative icon and adopts the kit's rules. The icon follows the preset's icon
 * set, as every other component's does. Running it again draws the same icon, so a rerender leaves one.
 */
export const mountIcon =
  (name: DrawnIcon) =>
  (el: Element | null | undefined): void => {
    if (!el) return;
    adoptUiStyle(el);
    el.replaceChildren(icon(el, name));
  };

/** The chevron of a select trigger. */
export const mountChevron = mountIcon('chevron-down');
/** The mark on the chosen option of an open list. */
export const mountCheck = mountIcon('check');
/** The two ways a row of pages goes. The icon turns around in right-to-left text. */
export const mountPrevious = mountIcon('chevron-left');
export const mountNext = mountIcon('chevron-right');
/** The cross of a button that closes, clears or removes. */
export const mountClose = mountIcon('x');
