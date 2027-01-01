import { mountCheck, type Attrs, type ToggleGroupProps, type ToggleItem as Item, type ToggleSize, type ToggleVariant } from '@flowact/ui';
import { adoptWith, TOGGLE_CLASS, TOGGLE_STYLE, toggleAttrs, toggleGroupAttrs, toggleGroupClass, toggleItemAttrs, toggleItemClass } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input, output } from '@angular/core';
import { Toggle as ToggleRoot, ToggleGroup as ToggleGroupRoot } from '@ui-sdk/angular/toggle';
import { FsAttrs } from './attrs.ts';
import { FormValue, NONE } from './form-control.ts';
import { host, type IconSource, ItemIcon, maybe } from './item-icon.ts';
import { FsMount } from './mount.ts';
import { adopts, given } from './part.ts';

/** `icon` is SVG path data or trusted markup as text, or a template. */
export type ToggleItem = Item<IconSource>;

@Component({
  selector: 'fs-toggle',
  imports: [ToggleRoot, FsAttrs],
  template: `<button type="button" uiToggle [class]="css" [fsAttrs]="attrs()" [pressed]="pressed()" [defaultPressed]="defaultPressed()" (pressedChange)="pressedChange.emit($event)" [disabled]="disabled()"><ng-content /></button>`,
  host: { '[style.display]': `'inline-flex'` },
})
export class Toggle {
  readonly pressed = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: maybe });
  readonly defaultPressed = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: maybe });
  readonly variant = input<ToggleVariant>();
  readonly size = input<ToggleSize>();
  readonly disabled = input(false, { transform: booleanAttribute });
  /** The accessible name of a toggle that holds only an icon. */
  readonly label = input<string>();
  readonly aria = input<Attrs>({});
  readonly pressedChange = output<boolean>();
  protected readonly css: string = TOGGLE_CLASS;
  protected readonly attrs = computed<Attrs>(() => ({ ...this.aria(), ...toggleAttrs(given({ variant: this.variant(), size: this.size(), label: this.label() })) }));

  constructor() {
    const element = host();
    adopts(element, adoptWith(...TOGGLE_STYLE));
  }
}

@Component({
  selector: 'fs-toggle-group',
  imports: [ToggleRoot, ToggleGroupRoot, FsAttrs, FsMount, ItemIcon],
  template: `<div uiToggleGroup [class]="css()" [fsAttrs]="attrs()" [multiple]="multiple()" [deselectable]="emptiable()" [orientation]="orientation()" [disabled]="disabled()" [loop]="loop()" [value]="$any(now())" [defaultValue]="$any(defaultValue())" (valueChange)="report(value, valueChange, $event)">
    @for (item of items(); track item.value) {
      <button type="button" uiToggle [value]="item.value" [disabled]="item.disabled ?? false" [class]="itemCss()" [fsAttrs]="itemAttrs(item)">@if (variant() === 'segmented') {<span class="fs-seg-check" [fsMount]="check"></span>}@if (item.icon) {<fs-item-icon [icon]="item.icon" />}@if (!iconOnly() || item.icon === undefined) {{{ item.label }}}</button>
    }
  </div>`,
  host: { '[style.display]': `'inline-block'`, '[style.max-width]': `'100%'` },
})
export class ToggleGroup extends FormValue {
  readonly items = input.required<readonly ToggleItem[]>();
  readonly label = input.required<string>();
  readonly value = input<readonly string[]>();
  readonly defaultValue = input<readonly string[]>();
  readonly multiple = input(false, { transform: booleanAttribute });
  readonly emptiable = input(true, { transform: booleanAttribute });
  readonly orientation = input<'horizontal' | 'vertical'>('horizontal');
  readonly spacing = input<ToggleGroupProps['spacing']>();
  readonly variant = input<ToggleGroupProps['variant']>();
  readonly size = input<ToggleSize>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly iconOnly = input(false, { transform: booleanAttribute });
  readonly loop = input(true, { transform: booleanAttribute });
  readonly aria = input<Attrs>({});
  readonly valueChange = output<string[]>();
  protected readonly now = this.filled(this.value, () => NONE);
  private readonly look = computed(() => ({ label: this.label(), iconOnly: this.iconOnly(), ...given({ variant: this.variant(), size: this.size(), spacing: this.spacing() }) }));
  protected readonly css = computed(() => toggleGroupClass(this.look()));
  protected readonly attrs = computed<Attrs>(() => ({ ...this.marked(this.aria()), ...toggleGroupAttrs(this.look()) }));
  protected readonly itemCss = computed(() => toggleItemClass(this.look()));
  protected readonly check = mountCheck;

  constructor() {
    super();
    const element = host();
    adopts(element, adoptWith(...TOGGLE_STYLE));
  }

  protected itemAttrs(item: ToggleItem): Attrs {
    return toggleItemAttrs(this.look(), item);
  }
}
