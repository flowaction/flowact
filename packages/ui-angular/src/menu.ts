import { mountCheck, type Attrs, type MenuActionEntry, type MenuEntry, type MenuItemContent, type OverlayAlign, type OverlaySide } from '@flowact/ui';
import { chooseItem, MENU_CLASS, menuKey, mountSvg, mountMenu, mountShortcut, mountNext, placement } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, Directive, input, output, type Signal, type TemplateRef, viewChild } from '@angular/core';
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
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
} from '@ui-sdk/angular/menu';
import { ariaKeyshortcuts, formatShortcut } from '@ui-sdk/core';
import { FsAttrs } from './attrs.ts';
import { FsMount } from './mount.ts';
import { Overlay } from './overlay.ts';
import { given } from './part.ts';

type Choose = (value: string, item: MenuActionEntry) => void;
type ItemTemplate = TemplateRef<{ $implicit: MenuItemContent }>;

/** The rows of a menu, on the element that holds them, so nothing stands between a menu and its rows. */
@Component({
  selector: '[fsMenuEntries]',
  imports: [NgTemplateOutlet, MenuCheckboxItem, MenuGroup, MenuGroupLabel, MenuItem, MenuItemIndicator, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuSub, MenuSubContent, MenuSubTrigger, FsMount, MenuEntries],
  template: `<ng-template #row let-item>
      @if (item.icon !== undefined) {<span [class]="css.icon" [fsMount]="glyph(item.icon)"></span>}
      <span [class]="css.label" [fsMount]="adopt">@if (custom(); as own) {<ng-container [ngTemplateOutlet]="own" [ngTemplateOutletContext]="{ $implicit: item }" />} @else {{{ item.label }}}</span>
      @if (item.shortcut !== undefined) {<span [class]="css.shortcut" aria-hidden="true" [fsMount]="keys(item.shortcut)"></span>}
    </ng-template>
    @if (label() !== undefined) {<div uiMenuGroupLabel [class]="css.groupLabel">{{ label() }}</div>}
    @for (option of options(); track option.value) {
      <div uiMenuRadioItem [class]="css.item" [value]="option.value" [label]="option.label" [disabled]="option.disabled" [closeOnSelect]="closeOnSelect()">
        <ng-container [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ $implicit: option }" />
        <span [class]="css.end"><span *uiMenuItemIndicator><span [fsMount]="check"></span></span></span>
      </div>
    }
    @for (item of items(); track $index) {
      @switch (item.type) {
        @case ('separator') {
          <div uiMenuSeparator [class]="css.separator"></div>
        }
        @case ('group') {
          <div uiMenuGroup fsMenuEntries [class]="css.group" [items]="item.items" [label]="item.label" [choose]="choose()" [custom]="custom()"></div>
        }
        @case ('radio') {
          <div uiMenuRadioGroup fsMenuEntries [class]="css.group" [value]="$any(item.value)" [defaultValue]="item.defaultValue" (valueChange)="item.onChange?.($any($event))" [options]="item.options" [label]="item.label" [closeOnSelect]="item.closeOnSelect" [custom]="custom()"></div>
        }
        @case ('submenu') {
          <ng-container uiMenuSub>
            <div uiMenuSubTrigger [class]="css.item" [disabled]="item.disabled">
              <ng-container [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ $implicit: item }" />
              <span [class]="css.end"><span [fsMount]="more"></span></span>
            </div>
            <div *uiMenuSubContent fsMenuEntries [class]="css.menu" [items]="item.items" [choose]="choose()" [custom]="custom()"></div>
          </ng-container>
        }
        @case ('checkbox') {
          <div uiMenuCheckboxItem [class]="css.item" [value]="key(item)" [label]="item.label" [disabled]="item.disabled" [checked]="item.checked" [defaultChecked]="item.defaultChecked" [closeOnSelect]="item.closeOnSelect" (checkedChange)="item.onCheckedChange?.($event)">
            <ng-container [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ $implicit: item }" />
            <span [class]="css.end"><span *uiMenuItemIndicator><span [fsMount]="check"></span></span></span>
          </div>
        }
        @default {
          @if (item.href !== undefined && !item.disabled) {
            <a uiMenuItem [class]="css.item" [class.is-danger]="item.tone === 'danger'" [attr.href]="item.href" [attr.target]="item.target" [value]="key(item)" [label]="item.label" [disabled]="item.disabled" [closeOnSelect]="item.closeOnSelect" (select)="run(item, $event)">
              <ng-container [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ $implicit: item }" />
            </a>
          } @else {
            <div uiMenuItem [class]="css.item" [class.is-danger]="item.tone === 'danger'" [value]="key(item)" [label]="item.label" [disabled]="item.disabled" [closeOnSelect]="item.closeOnSelect" (select)="run(item, $event)">
              <ng-container [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ $implicit: item }" />
            </div>
          }
        }
      }
    }`,
})
export class MenuEntries {
  readonly items = input<readonly MenuEntry[]>([]);
  readonly options = input<readonly (MenuItemContent & { value: string })[]>([]);
  readonly label = input<string>();
  readonly closeOnSelect = input<boolean>();
  readonly choose = input<Choose>();
  readonly custom = input<ItemTemplate>();
  protected readonly css: Readonly<Record<string, string>> = MENU_CLASS;
  protected readonly adopt = mountMenu;
  protected readonly check = mountCheck;
  protected readonly more = mountNext;
  protected readonly glyph = mountSvg;
  protected readonly key = menuKey;
  protected readonly keys = (shortcut: string) => mountShortcut(shortcut, formatShortcut, ariaKeyshortcuts);

  protected run(item: MenuActionEntry, chosen: { event: Event; waitUntil: (work: Promise<unknown>) => void }): void {
    const result = chooseItem(item, chosen.event, this.choose());
    if (result instanceof Promise) chosen.waitUntil(result);
  }
}

@Directive()
abstract class MenuBase extends Overlay {
  readonly items = input.required<readonly MenuEntry[]>();
  /** Leaves the trigger as it is. In a ContextMenu, the browser's own menu shows. */
  readonly disabled = input(false, { transform: booleanAttribute });
  /** Draws the label of a row in the app's own way: `<ng-template #row let-item>`. `label` stays what typing finds. */
  readonly itemTemplate = input<ItemTemplate>();
  readonly aria = input<Attrs>({});
  /** Every plain row, in submenus too, after its own `onSelect`. */
  readonly select = output<{ value: string; item: MenuActionEntry }>();
  protected readonly choose: Choose = (value, item) => this.select.emit({ value, item });
  protected readonly css: Readonly<Record<string, string>> = MENU_CLASS;

  /** @internal */
  override triggerOff(): boolean {
    return this.disabled();
  }
}

const TEMPLATE = `<ng-container uiMenu [open]="open()" [defaultOpen]="defaultOpen()" (openChange)="openChange.emit($event)">
    <div *uiMenuContent="$any(place())" fsMenuEntries [class]="css.menu" [fsAttrs]="aria()" [items]="items()" [choose]="choose" [custom]="itemTemplate()"></div>
  </ng-container>`;
const IMPORTS = [Menu, MenuContent, MenuEntries, FsAttrs];

/** Actions and settings from a button. `[fsTrigger]` puts the behaviour on it. */
@Component({ selector: 'fs-dropdown-menu', imports: IMPORTS, template: TEMPLATE, host: { '[style.display]': `'contents'` } })
export class DropdownMenu extends MenuBase {
  readonly side = input<OverlaySide>();
  readonly align = input<OverlayAlign>('start');
  readonly sideOffset = input<number>();
  /** @internal */
  readonly root: Signal<unknown> = viewChild(Menu);
  protected readonly place = computed(() => placement(given({ side: this.side(), align: this.align(), sideOffset: this.sideOffset() })));
}

/** The same menu at the pointer, on a right click, a long press, or Shift+F10 on an area that takes focus. */
@Component({ selector: 'fs-context-menu', imports: IMPORTS, template: TEMPLATE, host: { '[style.display]': `'contents'` } })
export class ContextMenu extends MenuBase {
  /** @internal */
  override readonly opensWith = 'context';
  /** @internal */
  readonly root: Signal<unknown> = viewChild(Menu);
  protected readonly place = () => undefined;
}
