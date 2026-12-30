// SplitButton: a button and, attached to it, a menu of its other ways.
import { ButtonGroupPart } from './parts.ts';
import type { MenuActionEntry, MenuEntry } from './menu.ts';
import type { PlacementProps } from './popover.ts';
import { adoptWith } from './style.ts';
import type { ButtonProps, OpenProps } from './types.ts';

export interface SplitButtonMessages {
  /** Names the button that opens the menu. */
  more: string;
}
export const SPLIT_BUTTON_MESSAGES: SplitButtonMessages = { more: 'More actions' };

export interface SplitButtonProps extends ButtonProps, OpenProps, PlacementProps {
  /** The menu, as a DropdownMenu takes it. */
  items: readonly MenuEntry[];
  /** Every plain row, after its own `onSelect`. */
  onSelect?: (value: string, item: MenuActionEntry) => void;
  /** Turns off the menu alone. `disabled` turns off both, and so does `loading`. */
  menuDisabled?: boolean;
  messages?: Partial<SplitButtonMessages>;
}

export const SPLIT_CLASS = { group: 'fs-group fs-split', more: 'fs-split-more' } as const;

const CSS =
  // The menu opens inside the group, so the last button cannot be told by being the last child.
  '.fs-split > .fs-btn:not(.fs-split-more){border-start-end-radius:0;border-end-end-radius:0}.fs-split > .fs-btn.fs-split-more{border-start-end-radius:var(--fs-radius-control);border-end-end-radius:var(--fs-radius-control)}' +
  // Two filled buttons need a line between them.
  '.fs-split > .fs-split-more:is(:not([data-variant]),[data-variant="destructive"],[data-variant="secondary"]){margin-inline-start:0;border-inline-start:1px solid color-mix(in oklab,var(--_fg) 35%,transparent)}';
export const mountSplit = /* @__PURE__ */ adoptWith(...ButtonGroupPart.css, CSS);
