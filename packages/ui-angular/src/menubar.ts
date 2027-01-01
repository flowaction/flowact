import type { MenuActionEntry, MenubarMenu, MenuItemContent } from '@flowact/ui';
import { adoptWith, MENU_CLASS, MENUBAR_STYLE, menubarTrigger, placement } from '@flowact/ui/internal';
import { Component, input, output, type TemplateRef } from '@angular/core';
import { Menu, MenuContent, MenuTrigger } from '@ui-sdk/angular/menu';
import { Menubar as Root } from '@ui-sdk/angular/menubar';
import { FsAttrs } from './attrs.ts';
import { host } from './item-icon.ts';
import { MenuEntries } from './menu.ts';
import { adopts } from './part.ts';

/** The menus of an application in a row. */
@Component({
  selector: 'fs-menubar',
  hostDirectives: [{ directive: Root, inputs: ['orientation', 'loop', 'disabled'] }],
  imports: [Menu, MenuTrigger, MenuContent, MenuEntries, FsAttrs],
  template: `@for (menu of menus(); track $index) {
    <ng-container uiMenu>
      <button uiMenuTrigger type="button" class="fs-btn" [fsAttrs]="look" [disabled]="menu.disabled ?? false">{{ menu.label }}</button>
      <div *uiMenuContent="$any(place)" fsMenuEntries [class]="css" [items]="menu.items" [choose]="choose" [custom]="itemTemplate()"></div>
    </ng-container>
  }`,
  host: { class: 'fs-menubar', '[attr.aria-label]': 'label()' },
})
export class Menubar {
  readonly menus = input.required<readonly MenubarMenu[]>();
  readonly label = input.required<string>();
  /** Draws the label of a row in the app's own way: `<ng-template #row let-item>`. */
  readonly itemTemplate = input<TemplateRef<{ $implicit: MenuItemContent }>>();
  /** Every plain row of every menu, after its own `onSelect`. */
  readonly select = output<{ value: string; item: MenuActionEntry }>();
  protected readonly css: string = MENU_CLASS.menu;
  protected readonly look = menubarTrigger;
  protected readonly place: object = placement({ align: 'start' });
  protected readonly choose = (value: string, item: MenuActionEntry) => this.select.emit({ value, item });

  constructor() {
    const element = host();
    adopts(element, adoptWith(...MENUBAR_STYLE));
  }
}
