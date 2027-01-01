'use client';

import type { MenubarProps, MenuItemContent } from '@flowact/ui';
import { MENU_CLASS, MENUBAR_STYLE, menubarTrigger, placement } from '@flowact/ui/internal';
import { Menu, MenuContent, MenuTrigger } from '@ui-sdk/react/menu';
import { Menubar as Root } from '@ui-sdk/react/menubar';
import type { ComponentPropsWithRef, ElementType, ReactNode } from 'react';
import { takesRef } from './compat.ts';
import { classes } from './dialog.tsx';
import { Entries } from './menu.tsx';
import { useAdopt } from './part.tsx';

interface Slots {
  /** Draws the label of a row in the app's own way. */
  renderItem?: (item: MenuItemContent) => ReactNode;
  /** A router's link, for the rows with an `href`. */
  linkAs?: ElementType;
}

/** The menus of an application in a row. */
export const Menubar = /* @__PURE__ */ takesRef(function Menubar({ menus, label, orientation, loop, disabled, onSelect, renderItem, linkAs, className, ref, ...rest }: MenubarProps & Slots & Omit<ComponentPropsWithRef<'div'>, keyof MenubarProps | 'children'> & { [data: `data-${string}`]: unknown }) {
  return (
    <Root {...(rest as object)} {...({ orientation, loop, disabled } as object)} aria-label={label} className={classes('fs-menubar', className)} ref={useAdopt(MENUBAR_STYLE, ref as never)}>
      {menus.map((menu, index) => (
        <Menu key={index}>
          <MenuTrigger {...menubarTrigger} className="fs-btn" disabled={menu.disabled ?? false}>
            {menu.label}
          </MenuTrigger>
          <MenuContent className={MENU_CLASS.menu} {...(placement({ align: 'start' }) as object)}>
            <Entries items={menu.items} {...(onSelect && { onSelect })} {...(renderItem && { renderItem })} {...(linkAs && { linkAs })} />
          </MenuContent>
        </Menu>
      ))}
    </Root>
  );
});
