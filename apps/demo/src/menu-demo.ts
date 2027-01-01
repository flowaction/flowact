/**
 * `?menu`: a menu the page draws for a record, in every view. `?menu=pass` leaves the browser's own menu to open.
 * `window.menus` holds what `onMenu` said.
 */
import type { Id } from '@flowact/data';
import type { MenuInfo, OpenPart } from '@flowact/dom';

export const menus: { id: Id; part: OpenPart; type: string; start?: number; x: number; y: number }[] = [];
Object.assign(window, { menus });

const mode = new URLSearchParams(location.search).get('menu');
const box = document.createElement('div');
box.id = 'menu';
box.popover = 'auto';
box.setAttribute('role', 'menu');
box.style.cssText = 'position:fixed;inset:auto;margin:0;padding:4px';

export const onMenu = (menu: MenuInfo<unknown>): void => {
  menus.push({ id: menu.id, part: menu.part, type: menu.event.type, ...(menu.start !== undefined && { start: menu.start }), x: menu.x, y: menu.y });
  if (mode === 'pass') return;
  menu.event.preventDefault();
  const item = document.createElement('button');
  item.type = 'button';
  item.setAttribute('role', 'menuitem');
  item.textContent = `Open ${menu.id}`;
  item.addEventListener('click', () => box.hidePopover());
  box.replaceChildren(item);
  document.body.append(box);
  box.style.left = `${menu.x}px`;
  box.style.top = `${menu.y}px`;
  box.showPopover();
  item.focus();
};
/** The option for a page whose address has `?menu`. */
export const menuOption: { readonly onMenu?: typeof onMenu } = mode === null ? {} : { onMenu };
/** The handler an Angular template binds, which has no way to leave an output out. */
export const menuHandler = menuOption.onMenu ?? ((): void => {});
