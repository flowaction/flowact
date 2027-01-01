import { mountChevron, type Attrs, type FieldSize, type Item, type NativeSelectProps } from '@flowact/ui';
import { adoptWith, firstValue, inputAttrs, isGroup, mountNativeSelect, NATIVE_SELECT_CLASS, NATIVE_SELECT_CSS } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, afterRenderEffect, booleanAttribute, Component, computed, DestroyRef, ElementRef, inject, input, output, untracked, viewChild } from '@angular/core';
import { FieldControl } from '@ui-sdk/angular/field';
import { FsAttrs } from './attrs.ts';
import { FormValue } from './form-control.ts';
import { FsMount } from './mount.ts';
import { given } from './part.ts';

/** `aria` reaches the select itself, with any other native attribute in it, an `id` too. */
@Component({
  selector: 'fs-native-select',
  imports: [FieldControl, FsAttrs, FsMount, NgTemplateOutlet],
  template: `<span [class]="css" [fsAttrs]="look()">
    <select #select uiFieldControl [fsAttrs]="attrs()">
      @if (placeholder() !== undefined) {
        <option value="" disabled hidden [attr.selected]="first() === '' ? '' : null">{{ placeholder() }}</option>
      }
      @for (item of groups(); track $index) {
        @if (item.label === undefined) {
          <ng-container [ngTemplateOutlet]="options" [ngTemplateOutletContext]="{ $implicit: item.items }" />
        } @else {
          <optgroup [attr.label]="item.label" [disabled]="item.disabled"><ng-container [ngTemplateOutlet]="options" [ngTemplateOutletContext]="{ $implicit: item.items }" /></optgroup>
        }
      }
    </select>
    <span [fsMount]="chevron"></span>
  </span>
  <ng-template #options let-items>
    @for (item of $any(items); track item.value) {
      <option [value]="item.value" [disabled]="item.disabled ?? false" [attr.selected]="item.value === first() ? '' : null">{{ item.label }}</option>
    }
  </ng-template>`,
  host: { '[style.display]': `'contents'` },
})
export class NativeSelect extends FormValue {
  readonly items = input.required<NativeSelectProps['items']>();
  readonly value = input<string>();
  readonly defaultValue = input<string>();
  readonly valueChange = output<string>();
  readonly placeholder = input<string>();
  readonly name = input<string>();
  readonly aria = input<Attrs>({});
  readonly size = input<FieldSize>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  private readonly now = this.filled(this.value, () => '');
  private readonly select = viewChild.required<ElementRef<HTMLSelectElement>>('select');
  /** Runs of plain options and headed groups, in order. */
  protected readonly groups = computed(() => this.items().map((item) => (isGroup(item) ? { label: item.label, items: item.items, disabled: item.disabled ?? false } : { label: undefined, items: [item], disabled: false })));
  /** Read once: the option marked `selected` is what the page opens with and what a form reset comes back to. */
  protected readonly first = computed(() => untracked(() => firstValue(this.props())));
  protected readonly css: string = NATIVE_SELECT_CLASS;
  protected readonly chevron = mountChevron;

  constructor() {
    super();
    let unmount = () => {};
    afterNextRender(() => {
      const element = this.select().nativeElement;
      adoptWith(NATIVE_SELECT_CSS)(element);
      unmount = mountNativeSelect(element, () => this.props(), (value) => this.report(this.value, this.valueChange, value));
    });
    afterRenderEffect(() => {
      this.items();
      const value = this.now();
      if (value !== undefined) this.select().nativeElement.value = value;
    });
    inject(DestroyRef).onDestroy(() => unmount());
  }

  private props(): Pick<NativeSelectProps, 'value' | 'defaultValue' | 'placeholder'> {
    return given({ value: this.now(), defaultValue: this.defaultValue(), placeholder: this.placeholder() });
  }

  protected look(): Attrs {
    return inputAttrs({ size: this.size() });
  }

  protected attrs(): Attrs {
    return { ...(this.name() !== undefined && { name: this.name() }), disabled: this.disabled() || undefined, required: this.required() || undefined, ...inputAttrs({ invalid: this.wrong() }), ...this.aria() };
  }
}
