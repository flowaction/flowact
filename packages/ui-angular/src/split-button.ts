import { useMessages } from '@flowact/angular/in-language';
import { mountChevron, type Attrs, type ButtonSize, type ButtonVariant, type MenuActionEntry, type MenuEntry, type MenuItemContent, type OverlayAlign, type OverlaySide, type SplitButtonMessages } from '@flowact/ui';
import { mountSplit, SPLIT_BUTTON_MESSAGES, SPLIT_CLASS } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input, output, type TemplateRef } from '@angular/core';
import { FsAttrs } from './attrs.ts';
import { Button } from './button.ts';
import { DropdownMenu } from './menu.ts';
import { FsMount } from './mount.ts';
import { maybe, Trigger } from './overlay.ts';

/** One action, and a menu of its other ways beside it. `aria` reaches the action's button, with any other native attribute in it. */
@Component({
  selector: 'fs-split-button',
  imports: [Button, DropdownMenu, FsAttrs, FsMount, Trigger],
  template: `<div role="group" [class]="css.group" [fsMount]="adopt">
      <button fsButton [variant]="variant()" [size]="size()" [tone]="tone()" [type]="type()" [disabled]="disabled()" [loading]="loading()" [fsAttrs]="aria()" (press)="press.emit()"><ng-content /></button>
      <button fsButton class="fs-split-more" [variant]="variant()" [size]="size()" [tone]="tone()" [disabled]="off()" [label]="told()?.more ?? more" [fsTrigger]="menu"><span class="fs-icon fs-icon-slot" [fsMount]="chevron"></span></button>
    </div>
    <fs-dropdown-menu #menu [items]="items()" [side]="side()" [align]="align()" [sideOffset]="sideOffset()" [open]="open()" [defaultOpen]="defaultOpen()" [disabled]="off()" [itemTemplate]="itemTemplate()" (openChange)="openChange.emit($event)" (select)="select.emit($event)" />`,
  host: { '[style.display]': `'inline-flex'` },
})
export class SplitButton {
  readonly items = input.required<readonly MenuEntry[]>();
  readonly variant = input<ButtonVariant>();
  readonly size = input<ButtonSize>();
  readonly tone = input<'danger'>();
  readonly type = input<'button' | 'submit' | 'reset'>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
  readonly menuDisabled = input(false, { transform: booleanAttribute });
  readonly side = input<OverlaySide>();
  readonly align = input<OverlayAlign>('end');
  readonly sideOffset = input<number>();
  readonly open = input<boolean | undefined, unknown>(undefined, { transform: maybe });
  readonly defaultOpen = input<boolean | undefined, unknown>(undefined, { transform: maybe });
  /** Draws the label of a row in the app's own way, as in a DropdownMenu. */
  readonly itemTemplate = input<TemplateRef<{ $implicit: MenuItemContent }>>();
  readonly messages = input<Partial<SplitButtonMessages>>();
  protected readonly told = useMessages('splitButton', () => this.messages());
  readonly aria = input<Attrs>({});
  readonly press = output<void>();
  readonly openChange = output<boolean>();
  readonly select = output<{ value: string; item: MenuActionEntry }>();
  protected readonly css: Readonly<Record<string, string>> = SPLIT_CLASS;
  protected readonly more: string = SPLIT_BUTTON_MESSAGES.more;
  protected readonly adopt = mountSplit;
  protected readonly chevron = mountChevron;
  protected readonly off = computed(() => this.disabled() || this.loading() || this.menuDisabled());
}
