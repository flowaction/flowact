'use client';

import { mountCheck, type MenuEntry, type MenuItemContent, type MenuProps } from '@flowact/ui';
import { chooseItem, MENU_CLASS as CLASS, menuKey, mountSvg, mountMenu, mountShortcut, mountNext, placement, safeHref } from '@flowact/ui/internal';
import { ariaKeyshortcuts, formatShortcut } from '@ui-sdk/core';
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuContextTrigger,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from '@ui-sdk/react/menu';
import type { ElementType, ReactElement, ReactNode } from 'react';
import { createElement, takesRef } from './compat.ts';
import { classes, type OverlayAttributes } from './dialog.tsx';

interface Slots extends OverlayAttributes {
  /** The app's own button, or for a ContextMenu the area. The menu puts its behaviour on it. */
  trigger: ReactElement;
  /** Draws the label of a row in the app's own way. `label` stays what typing finds. */
  renderItem?: (item: MenuItemContent) => ReactNode;
  /** A router's link, for the rows with an `href`. */
  linkAs?: ElementType;
}
type Shared = Pick<MenuProps, 'onSelect'> & Pick<Slots, 'renderItem' | 'linkAs'>;

function Row({ item, renderItem, end }: { item: MenuItemContent; renderItem: Slots['renderItem']; end?: ReactNode }) {
  return (
    <>
      {item.icon !== undefined && <span className={CLASS.icon} ref={mountSvg(item.icon)} />}
      <span className={CLASS.label} ref={mountMenu}>
        {renderItem ? renderItem(item) : item.label}
      </span>
      {item.shortcut !== undefined && <span className={CLASS.shortcut} aria-hidden="true" ref={mountShortcut(item.shortcut, formatShortcut, ariaKeyshortcuts)} />}
      {end !== undefined && <span className={CLASS.end}>{end}</span>}
    </>
  );
}

// Kept in the row, hidden while off: in a menu that starts open the browser may draw a row before it knows the row is on,
// and React then throws the server's markup away.
const checked = (
  <MenuItemIndicator keepMounted>
    <span ref={mountCheck} />
  </MenuItemIndicator>
);

export const Entries = ({ items, ...shared }: { items: readonly MenuEntry[] } & Shared) => items.map((item, index) => <Entry key={index} item={item} {...shared} />);

function Entry({ item, ...shared }: { item: MenuEntry } & Shared) {
  const { onSelect, renderItem, linkAs } = shared;
  switch (item.type) {
    case 'separator':
      return <MenuSeparator className={CLASS.separator} />;
    case 'group':
      return (
        <MenuGroup className={CLASS.group}>
          {item.label !== undefined && <MenuGroupLabel className={CLASS.groupLabel}>{item.label}</MenuGroupLabel>}
          <Entries items={item.items} {...shared} />
        </MenuGroup>
      );
    case 'submenu':
      return (
        <MenuSub>
          <MenuSubTrigger className={CLASS.item} disabled={item.disabled ?? false}>
            <Row item={item} renderItem={renderItem} end={<span ref={mountNext} />} />
          </MenuSubTrigger>
          <MenuSubContent className={CLASS.menu}>
            <Entries items={item.items} {...shared} />
          </MenuSubContent>
        </MenuSub>
      );
    case 'checkbox':
      return (
        <MenuCheckboxItem
          className={CLASS.item}
          value={menuKey(item)}
          label={item.label}
          {...({ disabled: item.disabled, checked: item.checked, defaultChecked: item.defaultChecked, closeOnSelect: item.closeOnSelect } as object)}
          onCheckedChange={(next) => item.onChange?.(next)}
        >
          <Row item={item} renderItem={renderItem} end={checked} />
        </MenuCheckboxItem>
      );
    case 'radio':
      return (
        <MenuRadioGroup className={CLASS.group} {...({ value: item.value, defaultValue: item.defaultValue } as object)} onValueChange={(next: string) => item.onChange?.(next)}>
          {item.label !== undefined && <MenuGroupLabel className={CLASS.groupLabel}>{item.label}</MenuGroupLabel>}
          {item.items.map((option) => (
            <MenuRadioItem key={option.value} className={CLASS.item} value={option.value} label={option.label} {...({ disabled: option.disabled, closeOnSelect: item.closeOnSelect } as object)}>
              <Row item={option} renderItem={renderItem} end={checked} />
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      );
    default:
      return (
        <MenuItem
          className={item.tone === 'danger' ? CLASS.danger : CLASS.item}
          value={menuKey(item)}
          label={item.label}
          {...({ disabled: item.disabled, closeOnSelect: item.closeOnSelect } as object)}
          onSelect={(event) => chooseItem(item, event, onSelect)}
          {...(item.href !== undefined && !item.disabled && { render: createElement(linkAs ?? 'a', { href: safeHref(item.href), target: item.target }) })}
        >
          <Row item={item} renderItem={renderItem} />
        </MenuItem>
      );
  }
}

function MenuBase({ context, trigger, items, onSelect, renderItem, linkAs, disabled, side, align, sideOffset, open, defaultOpen, onOpenChange, className, ...rest }: MenuProps & Slots & { context: boolean }) {
  const root = { open, defaultOpen, onOpenChange: (next: boolean) => onOpenChange?.(next) };
  const place = context ? {} : placement({ align: 'start', ...(side && { side }), ...(align && { align }), ...(sideOffset !== undefined && { sideOffset }) });
  const Trigger = context ? MenuContextTrigger : MenuTrigger;
  return (
    <Menu {...(root as object)}>
      <Trigger render={trigger} {...(disabled && { disabled })} />
      <MenuContent {...(rest as object)} {...(place as object)} className={classes(CLASS.menu, className)}>
        <Entries items={items} {...(onSelect && { onSelect })} {...(renderItem && { renderItem })} {...(linkAs && { linkAs })} />
      </MenuContent>
    </Menu>
  );
}

/** Actions and settings from a button. */
export const DropdownMenu = /* @__PURE__ */ takesRef(function DropdownMenu(props: MenuProps & Slots) {
  return <MenuBase {...props} context={false} />;
});

/** The same menu at the pointer, on a right click, a long press, or Shift+F10 on an area that takes focus. */
export const ContextMenu = /* @__PURE__ */ takesRef(function ContextMenu(props: Omit<MenuProps, 'side' | 'align' | 'sideOffset'> & Slots) {
  return <MenuBase {...props} context />;
});
