// What DropdownMenu and ContextMenu share across the four framework packages: the entries as data, the rules, and how
// a choice is told. The names say `entry`, so a grid or a schedule can hand the same data to its own menu.
import { adoptWith, heldByScript } from './style.ts';
import type { PlacementProps } from './popover.ts';
import type { OpenProps } from './types.ts';

/** What any row a person can move to shows. */
export interface MenuItemContent {
  label: string;
  /** Path data on a 24 x 24 box, or trusted SVG markup, as in an icon set of @flowact/theme. */
  icon?: string;
  /** Shown at the end of the row and told to screen readers, like `mod+s`. The app handles the keys. */
  shortcut?: string;
  disabled?: boolean;
}

export interface MenuActionEntry extends MenuItemContent {
  type?: 'item';
  /** What the menu's `onSelect` is told. The label unless said. */
  value?: string;
  tone?: 'danger';
  /** Makes the row a real link. */
  href?: string;
  target?: string;
  /** `false` keeps the menu open. */
  closeOnSelect?: boolean;
  /** `event.preventDefault()` keeps the menu open, and a link from being followed. While a returned promise runs the row is busy. */
  onSelect?: (event: Event) => unknown;
}

/** Stays open after a choice unless `closeOnSelect`. */
export interface MenuCheckboxEntry extends MenuItemContent {
  type: 'checkbox';
  value?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  closeOnSelect?: boolean;
}

export interface MenuRadioOption extends MenuItemContent {
  value: string;
}

/** Rows of which one is chosen. Stays open after a choice unless `closeOnSelect`. */
export interface MenuRadioEntry {
  type: 'radio';
  /** The name of the group. */
  label?: string;
  value?: string | null;
  defaultValue?: string;
  onChange?: (value: string) => void;
  options: readonly MenuRadioOption[];
  closeOnSelect?: boolean;
}

export interface MenuGroupEntry {
  type: 'group';
  label?: string;
  items: readonly MenuEntry[];
}

export interface MenuSubmenuEntry extends Omit<MenuItemContent, 'shortcut'> {
  type: 'submenu';
  items: readonly MenuEntry[];
}

export interface MenuSeparatorEntry {
  type: 'separator';
}

export type MenuEntry = MenuActionEntry | MenuCheckboxEntry | MenuRadioEntry | MenuGroupEntry | MenuSubmenuEntry | MenuSeparatorEntry;

export interface MenuProps extends OpenProps, PlacementProps {
  items: readonly MenuEntry[];
  /** Every plain row, in submenus too, after its own `onSelect`. */
  onSelect?: (value: string, item: MenuActionEntry) => void;
  /** Leaves the trigger as it is. In a ContextMenu, the browser's own menu shows. */
  disabled?: boolean;
}

export const MENU_CLASS = {
  menu: 'fs-pop fs-pop-menu fs-menu fs-menu-list',
  item: 'fs-item',
  danger: 'fs-item is-danger',
  icon: 'fs-item-icon',
  label: 'fs-item-label',
  shortcut: 'fs-item-hint',
  end: 'fs-item-end',
  group: 'fs-menu-group',
  groupLabel: 'fs-menu-label',
  separator: 'fs-menu-sep',
} as const;

// One icon anywhere in a menu moves every label of that menu in line with it, and none of its submenus'.
const WITH_ICONS = '.fs-menu-list:has(> .fs-item > .fs-item-icon,> .fs-menu-group > .fs-item > .fs-item-icon)';
const BARE = '.fs-item:not(:has(> .fs-item-icon))';
const CSS =
  heldByScript('.fs-menu-list') +
  '.fs-menu-list{box-sizing:border-box;width:max-content;min-width:max(180px,var(--anchor-width,0px));max-width:min(360px,calc(100vw - 16px));max-height:var(--available-height,none);overflow-y:auto;outline:none}.fs-menu-list .fs-menu-list{min-width:160px}' +
  '.fs-menu-group{display:grid;grid-template-columns:minmax(0,1fr);gap:1px}.fs-menu-sep{height:1px;margin:4px -4px;background:var(--fs-border)}' +
  // Focus follows the pointer from row to row, so focus alone marks the row and there is never a second one under a resting pointer.
  '.fs-menu-list .fs-item{outline:none;text-decoration:none;cursor:pointer}.fs-menu-list .fs-item[aria-disabled="true"]{cursor:default}.fs-menu-list .fs-item:hover:not(:focus){background:transparent}.fs-menu-list .fs-item:is(:focus,[aria-expanded="true"]){background:var(--fs-item-active-bg)}' +
  '.fs-menu-list .fs-item[aria-checked="true"] > .fs-item-end{color:var(--fs-accent)}.fs-menu-list .fs-item[aria-busy="true"]{opacity:.5}.fs-item-icon{display:inline-flex;flex:none;color:var(--fs-muted-fg)}.is-danger > .fs-item-icon{color:inherit}.fs-menu-list .fs-item-hint{margin-inline-start:16px}' +
  `${WITH_ICONS} > ${BARE},${WITH_ICONS} > .fs-menu-group > ${BARE}{padding-inline-start:calc(16px + var(--fs-icon-size))}` +
  '@media (forced-colors:active){.fs-menu-list .fs-item:focus{outline:2px solid Highlight;outline-offset:-2px}}';

/** Brings the rules to the root the menu opened in. Goes on the label of a row, which the kit owns. */
export const mountMenu = adoptWith(CSS);

/** A row's identity in the menu. */
export const menuKey = (item: MenuActionEntry | MenuCheckboxEntry): string => item.value ?? item.label;

/** Runs a plain row: its own handler, then the menu's unless the row refused the choice. */
export function chooseItem(item: MenuActionEntry, event: Event, onSelect: ((value: string, item: MenuActionEntry) => void) | undefined): unknown {
  const result = item.onSelect?.(event);
  if (!event.defaultPrevented) onSelect?.(menuKey(item), item);
  return result;
}

/** Writes the keys as this computer calls them. In the browser only, since a server cannot know which one it is. */
export const mountShortcut =
  (shortcut: string, format: (shortcut: string) => string, aria: (shortcut: string) => string) =>
  (el: Element | null | undefined): void => {
    if (!el) return;
    el.textContent = format(shortcut);
    el.parentElement?.setAttribute('aria-keyshortcuts', aria(shortcut));
  };
