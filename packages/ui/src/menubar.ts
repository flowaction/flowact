import { BUTTON_CSS } from './button.ts';
import type { MenuActionEntry, MenuEntry } from './menu.ts';
import { buttonLook } from './parts.ts';
import type { Attrs } from './types.ts';

export interface MenubarMenu {
  label: string;
  /** The same rows as in a DropdownMenu. */
  items: readonly MenuEntry[];
  disabled?: boolean;
}

/** The menus of an application. Once one is open, the arrow keys and the pointer go from menu to menu. */
export interface MenubarProps {
  menus: readonly MenubarMenu[];
  /** The accessible name. */
  label: string;
  orientation?: 'horizontal' | 'vertical';
  /** Whether the arrow keys go from the last menu to the first. True unless said. */
  loop?: boolean;
  disabled?: boolean;
  /** Every plain row of every menu, after its own `onSelect`. */
  onSelect?: (value: string, item: MenuActionEntry) => void;
}

export const MENUBAR_STYLE: readonly string[] = [
  BUTTON_CSS,
  '.fs-menubar{display:inline-flex;align-items:center;gap:2px;box-sizing:border-box;max-width:100%;padding:3px;border:1px solid var(--fs-border);border-radius:var(--fs-radius-control);background:var(--fs-card-bg);color:var(--fs-fg)}.fs-menubar[aria-orientation="vertical"]{flex-direction:column;align-items:stretch}.fs-menubar[aria-orientation="vertical"] > .fs-btn{justify-content:flex-start}.fs-menubar > .fs-btn[aria-expanded="true"]{--_bg:var(--fs-item-active-bg)}',
];

/** What the button of one menu carries, besides its class `fs-btn`. */
export const menubarTrigger: Attrs = buttonLook({ variant: 'ghost', size: 'sm' });
