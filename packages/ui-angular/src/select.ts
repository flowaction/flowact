import { useMessages } from '@flowact/angular/in-language';
import { ariaLabel, type Attrs, CLASS, type Item, type ListEntry, mountCheck, mountChevron, mountSelect, SELECT_MESSAGES, type SelectMessages, type SelectOptions, type SelectSize } from '@flowact/ui';
import { adoptWith, chosenIcon, controlAttrs, labelOf, listRows, mountSvg, mountClose, SELECT_CSS } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, input, output } from '@angular/core';
import { Select as SelectRoot, SelectClear, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectItemIndicator, SelectSeparator, SelectTrigger, SelectValue } from '@ui-sdk/angular/select';
import { FsAttrs } from './attrs.ts';
import { FormValue, NONE } from './form-control.ts';
import { FsMount } from './mount.ts';
import { given } from './part.ts';

/** Several values or one. A template that leaves `multiple` out gives `any` here, which means one. */
type Many<M> = 0 extends 1 & M ? false : M;
export type ValueIn<M> = Many<M> extends true ? readonly string[] : string | null;
export type ValueOut<M> = Many<M> extends true ? string[] : string | null;

export type Flag = boolean | '' | undefined;
/** `<fs-select clearable>` means true. An input nobody set stays undefined, which leaves it to the field around the control. */
export const toFlag = (value: Flag): boolean | undefined => (value === undefined ? undefined : value !== false);

/** What the control says of itself: what the app gave, and nothing for the rest. */
export const controlOwn = (own: { id: string | undefined; label: string | undefined; labelledby: string | undefined; describedby: string | undefined }): Attrs =>
  given({ id: own.id, 'aria-label': own.label, 'aria-labelledby': own.labelledby, 'aria-describedby': own.describedby }) as Attrs;

/**
 * The element is the box: `class`, `style` and `data-*` stay on it. Its `id` and accessible name move to the control
 * inside. Further attributes for the control go through `aria`.
 */
@Component({
  selector: 'fs-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, SelectRoot, SelectClear, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectItemIndicator, SelectSeparator, SelectTrigger, SelectValue, FsAttrs, FsMount],
  template: `<ng-container uiSelect [items]="$any(items())" [multiple]="multiple()" [value]="$any(now())" [defaultValue]="$any(defaultValue())" (valueChange)="report(value, valueChange, $any($event))"
      [itemToLabel]="$any(toLabel())" [disabled]="disabled()" [readOnly]="readOnly()" [required]="required()" [name]="$any(name())" [form]="$any(form())" [autoComplete]="$any(autoComplete())"
      [open]="open()" [defaultOpen]="defaultOpen()" (beforeOpenChange)="$event.value && readOnly() && $event.cancel()" (openChange)="openChange.emit($event)" [virtualFocus]="true" [loop]="false">
    <button type="button" uiSelectTrigger [class]="css.select" [fsAttrs]="attrs()">
      <span uiSelectValue #shown="uiSelectValue" class="fs-select-value" [maxLabels]="maxLabels()" [getMoreLabel]="words().more">
        @for (icon of icons(shown.state().value); track icon) {<span class="fs-item-icon" [fsMount]="itemIcon(icon)"></span>}
        <span class="fs-select-text" [class.is-placeholder]="shown.state().placeholder">{{ shown.state().placeholder ? (placeholder() ?? words().placeholder) : shown.state().label }}</span>
      </span>
      <span [class]="css.chevron" [fsMount]="chevron"></span>
    </button>
    @if (clearable()) {
      <button type="button" *uiSelectClear class="fs-btn fs-select-clear" data-variant="ghost" data-size="xs" data-icon="" [attr.aria-label]="words().clear"><span class="fs-glyph" [fsMount]="x"></span></button>
    }
    <ng-template uiSelectContent [sideOffset]="4" align="start" [alignItemWithTrigger]="alignItemWithTrigger() ?? false">
      <div [class]="css.list" [fsAttrs]="listAttrs()">
        @for (row of rows(); track row.key) {
          @switch (row.type) {
            @case ('separator') {<div uiSelectSeparator class="fs-sep"></div>}
            @case ('group') {
              <div uiSelectGroup class="fs-item-group">
                <div uiSelectGroupLabel class="fs-menu-label">{{ row.label }}</div>
                <ng-container [ngTemplateOutlet]="options" [ngTemplateOutletContext]="{ $implicit: row.items }" />
              </div>
            }
            @default {<ng-container [ngTemplateOutlet]="options" [ngTemplateOutletContext]="{ $implicit: row.items }" />}
          }
        }
        <ng-template #options let-list>
          @for (item of asItems(list); track item.value) {
            <div uiSelectItem [class]="css.option" [value]="item.value" [label]="item.label" [disabled]="item.disabled ?? false">
              @for (icon of iconOf(item); track icon) {<span class="fs-item-icon" [fsMount]="itemIcon(icon)"></span>}
              <span [class]="css.optionLabel">{{ item.label }}@if (item.description) {<span class="fs-item-desc">{{ item.description }}</span>}</span>
              <span [class]="css.optionEnd"><span *uiSelectItemIndicator [fsMount]="check"></span></span>
            </div>
          }
        </ng-template>
      </div>
    </ng-template>
  </ng-container>`,
  host: { '[class]': 'css.selectRoot', '[attr.data-multiple]': 'multiple() ? "" : null', '[attr.id]': 'null', '[attr.aria-label]': 'null', '[attr.aria-labelledby]': 'null', '[attr.aria-describedby]': 'null' },
})
export class Select<M extends boolean = false> extends FormValue {
  readonly items = input.required<readonly ListEntry[]>();
  readonly multiple = input<M>();
  /** The app owns the value: a page that keeps the old one keeps showing the old one. */
  readonly value = input<ValueIn<M>>();
  /** The control owns the value, and a form reset returns to this one. */
  readonly defaultValue = input<ValueIn<M>>();
  readonly aria = input<Attrs>();
  readonly placeholder = input<string>();
  readonly size = input<SelectSize>();
  readonly disabled = input<boolean | undefined, Flag>(undefined, { transform: toFlag });
  readonly readOnly = input<boolean | undefined, Flag>(undefined, { transform: toFlag });
  readonly required = input<boolean | undefined, Flag>(undefined, { transform: toFlag });
  readonly clearable = input<boolean | undefined, Flag>(undefined, { transform: toFlag });
  readonly name = input<string>();
  readonly form = input<string>();
  readonly labelFor = input<SelectOptions['labelFor']>();
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean | undefined, Flag>(undefined, { transform: toFlag });
  readonly autoComplete = input<string>();
  readonly alignItemWithTrigger = input<boolean | undefined, Flag>(undefined, { transform: toFlag });
  /** How many labels the closed control shows before it counts the rest. */
  readonly maxLabels = input<number>();
  readonly messages = input<Partial<SelectMessages>>();
  protected readonly told = useMessages('select', () => this.messages());
  readonly id = input<string>();
  readonly label = input<string | undefined>(undefined, { alias: 'aria-label' });
  readonly labelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });
  readonly describedby = input<string | undefined>(undefined, { alias: 'aria-describedby' });
  readonly valueChange = output<ValueOut<M>>();
  readonly openChange = output<boolean>();

  protected readonly now = this.filled<unknown>(this.value, () => (this.multiple() ? NONE : null));
  protected readonly words = computed(() => ({ ...SELECT_MESSAGES, ...given(this.told() ?? {}) }));
  protected readonly toLabel = computed(() => labelOf({ items: this.items(), labelFor: this.labelFor() }));
  protected readonly rows = computed(() => listRows(this.items()));
  protected readonly attrs = computed<Attrs>(() => ({ ...controlOwn({ id: this.id(), label: this.label(), labelledby: this.labelledby(), describedby: this.describedby() }), ...controlAttrs({ aria: this.aria(), invalid: this.wrong(), size: this.size() }) }));
  protected readonly listAttrs = computed<Attrs>(() => given({ 'aria-label': ariaLabel(this.aria()) ?? this.label() }) as Attrs);
  protected readonly icons = (value: unknown): string[] => [chosenIcon(this.items(), value) ?? []].flat();
  protected readonly iconOf = (item: Item): string[] => (item.icon ? [item.icon] : []);
  protected readonly asItems = (items: unknown): readonly Item[] => items as readonly Item[];
  /** Template only. Typed wide, so the class strings stay out of the published declarations. */
  protected readonly css: Readonly<Record<string, string>> = CLASS;
  protected readonly chevron = mountChevron;
  protected readonly check = mountCheck;
  protected readonly x = mountClose;
  protected readonly itemIcon = mountSvg;

  constructor() {
    super();
    const root = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let unmount = () => {};
    afterNextRender(() => {
      adoptWith(SELECT_CSS)(root);
      unmount = mountSelect(root);
    });
    inject(DestroyRef).onDestroy(() => unmount());
  }
}
