import { useMessages } from '@flowact/angular/in-language';
import { ariaLabel, type Attrs, CLASS, type ComboboxMessages, type ComboboxOptions, type Item, type ListEntry, type ListStatus, mountCheck, mountChevron, type SelectSize } from '@flowact/ui';
import { adoptWith, boxAnchor, chosenIcon, COMBOBOX_CSS, COMBOBOX_MESSAGES, comboboxAnnouncement, comboboxClass, comboboxHighlight, comboboxStatus, controlAttrs, labelOf, listRows, mountCombobox, mountSvg, mountPlus, mountClose, searchReporter } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, input, output, signal } from '@angular/core';
import {
  Combobox as ComboboxRoot, ComboboxChip, ComboboxChipRemove, ComboboxChips, ComboboxClear, ComboboxContent, ComboboxCreate, ComboboxGroup, ComboboxGroupLabel, ComboboxInput, ComboboxItem,
  ComboboxItemIndicator, ComboboxItemText, ComboboxList, ComboboxSeparator, ComboboxStatus, ComboboxTrigger, ComboboxValue,
} from '@ui-sdk/angular/combobox';
import { FsAttrs } from './attrs.ts';
import { FormValue, NONE } from './form-control.ts';
import { FsMount } from './mount.ts';
import { given } from './part.ts';
import { controlOwn, type Flag, toFlag, type ValueIn, type ValueOut } from './select.ts';

/**
 * The element is the box: `class`, `style` and `data-*` stay on it. Its `id` and accessible name move to the input
 * inside. Further attributes for the input go through `aria`.
 */
@Component({
  selector: 'fs-combobox',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet, ComboboxRoot, ComboboxChip, ComboboxChipRemove, ComboboxChips, ComboboxClear, ComboboxContent, ComboboxCreate, ComboboxGroup, ComboboxGroupLabel, ComboboxInput, ComboboxItem,
    ComboboxItemIndicator, ComboboxItemText, ComboboxList, ComboboxSeparator, ComboboxStatus, ComboboxTrigger, ComboboxValue, FsAttrs, FsMount,
  ],
  template: `<ng-container uiCombobox [items]="$any(items())" [multiple]="multiple()" [value]="$any(held())" [defaultValue]="$any(defaultValue())" (valueChange)="change($event)"
      [itemToLabel]="$any(toLabel())" [disabled]="disabled()" [readOnly]="readOnly()" [required]="required()" [name]="$any(name())" [form]="$any(form())"
      [open]="open()" [defaultOpen]="defaultOpen()" (openChange)="opened($event)" [query]="$any(query())" (queryChange)="queryChange.emit($event)" (beforeQueryChange)="search_.changed($event.value, $event)"
      [filter]="$any(filter())" [status]="$any(status())" (loadMore)="loadMore.emit()" [maxSelected]="maxSelected()" [keepQuery]="keepQuery()"
      [autoHighlight]="highlight()" [allowCustomValue]="freeText() === true" [announcement]="$any(announcement())" [pendingAnnouncement]="words().creating" [loop]="false">
    <span [class]="css.box" [attr.data-size]="size()">
      @if (multiple()) {
        <span uiComboboxChips [class]="css.chips">
          <span uiComboboxValue #many="uiComboboxValue" [style.display]="'contents'">
            @for (one of asValues(many.state().value); track one) {
              <span uiComboboxChip [value]="one" [class]="css.chip">
                <span>{{ many.state().labels[$index] }}</span>
                <button type="button" uiComboboxChipRemove class="fs-btn" data-variant="ghost" data-size="xs" data-icon="" [attr.aria-label]="words().remove(many.state().labels[$index] ?? one)"><span class="fs-glyph" [fsMount]="x"></span></button>
              </span>
            }
          </span>
          <input uiComboboxInput [fsAttrs]="attrs()" />
        </span>
      } @else {
        <span uiComboboxValue #single="uiComboboxValue" [style.display]="'contents'">
          @for (icon of icons(single.state().value); track icon) {<span class="fs-item-icon" [fsMount]="itemIcon(icon)"></span>}
        </span>
        <input uiComboboxInput [fsAttrs]="attrs()" />
      }
      @if (clearable()) {
        <button type="button" *uiComboboxClear class="fs-btn" data-variant="ghost" data-size="xs" data-icon="" [attr.aria-label]="words().clear"><span class="fs-glyph" [fsMount]="x"></span></button>
      }
      <button type="button" uiComboboxTrigger class="fs-btn" data-variant="ghost" data-size="xs" data-icon="" [attr.aria-label]="words().open"><span class="fs-glyph" [fsMount]="chevron"></span></button>
    </span>
    <ng-template uiComboboxContent [sideOffset]="4" align="start" [anchor]="$any(anchor)">
      <div [class]="css.list">
        <div uiComboboxStatus #state="uiComboboxStatus" class="fs-combo-status">
          @let line = statusLine(state.state());
          @if (line.loading) {<span class="fs-spinner" data-size="sm" aria-hidden="true"></span>}
          @if (line.text) {<span [class.is-quiet]="line.quiet">{{ line.text }}</span>}
        </div>
        <div uiComboboxList #list="uiComboboxList" class="fs-menu" [fsAttrs]="listAttrs()">
          @for (row of rows(list.state().items); track row.key) {
            @switch (row.type) {
              @case ('separator') {<div uiComboboxSeparator class="fs-sep"></div>}
              @case ('group') {
                <div uiComboboxGroup class="fs-item-group">
                  <div uiComboboxGroupLabel class="fs-menu-label">{{ row.label }}</div>
                  <ng-container [ngTemplateOutlet]="options" [ngTemplateOutletContext]="{ $implicit: row.items }" />
                </div>
              }
              @default {<ng-container [ngTemplateOutlet]="options" [ngTemplateOutletContext]="{ $implicit: row.items }" />}
            }
          }
          @if (onCreate()) {
            <div uiComboboxCreate #made="uiComboboxCreate" [class]="css.option" (create)="create($event)">
              <span class="fs-item-icon" [fsMount]="plus"></span>
              <span [class]="css.optionLabel">{{ made.state().error ? words().createError(made.state().query) : words().create(made.state().query) }}</span>
            </div>
          }
          <ng-template #options let-list>
            @for (item of asItems(list); track item.value) {
              <div uiComboboxItem [class]="css.option" [value]="item.value" [label]="item.label" [keywords]="$any(item.keywords)" [disabled]="item.disabled ?? false">
                @for (icon of iconOf(item); track icon) {<span class="fs-item-icon" [fsMount]="itemIcon(icon)"></span>}
                <span [class]="css.optionLabel"><span uiComboboxItemText></span>@if (item.description) {<span class="fs-item-desc">{{ item.description }}</span>}</span>
                <span [class]="css.optionEnd"><span *uiComboboxItemIndicator [fsMount]="check"></span></span>
              </div>
            }
          </ng-template>
        </div>
      </div>
    </ng-template>
  </ng-container>`,
  host: { '[class]': 'css.root', '[attr.id]': 'null', '[attr.aria-label]': 'null', '[attr.aria-labelledby]': 'null', '[attr.aria-describedby]': 'null' },
})
export class Combobox<M extends boolean = false> extends FormValue {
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
  readonly labelFor = input<ComboboxOptions['labelFor']>();
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean | undefined, Flag>(undefined, { transform: toFlag });
  /** The text in the input, when the app owns it. */
  readonly query = input<string>();
  readonly filter = input<ComboboxOptions['filter']>();
  readonly status = input<ListStatus>();
  /** Offers to create the typed text. An input, not an output: the promise it returns keeps the row busy. */
  readonly onCreate = input<ComboboxOptions['onCreate']>();
  /** Text that matches no option becomes the value. */
  readonly freeText = input<boolean | undefined, Flag>(undefined, { transform: toFlag });
  readonly maxSelected = input<number>();
  readonly keepQuery = input<boolean | undefined, Flag>(undefined, { transform: toFlag });
  readonly messages = input<Partial<ComboboxMessages>>();
  protected readonly told = useMessages('combobox', () => this.messages());
  readonly id = input<string>();
  readonly label = input<string | undefined>(undefined, { alias: 'aria-label' });
  readonly labelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });
  readonly describedby = input<string | undefined>(undefined, { alias: 'aria-describedby' });
  readonly valueChange = output<ValueOut<M>>();
  readonly openChange = output<boolean>();
  readonly queryChange = output<string>();
  /** The text to look options up by, for a list that comes from a server. Empty when the whole list is wanted. */
  readonly search = output<string>();
  /** The end of the list was reached, so the app can add the next page. */
  readonly loadMore = output<void>();

  private readonly now = this.filled<unknown>(this.value, () => (this.multiple() ? NONE : null));
  // The input takes the chosen label at once. Showing the choice for one render and then what the app holds puts the old
  // label back when the app kept the old value.
  private readonly picked = signal<{ value: unknown } | null>(null);
  private readonly injector = inject(Injector);
  protected readonly held = computed<unknown>(() => {
    const picked = this.picked();
    return picked ? picked.value : this.now();
  });
  protected readonly words = computed(() => ({ ...COMBOBOX_MESSAGES, ...given(this.told() ?? {}) }));
  protected readonly toLabel = computed(() => labelOf({ items: this.items(), labelFor: this.labelFor() }));
  protected readonly attrs = computed<Attrs>(() => ({
    ...(given({ placeholder: this.placeholder() }) as Attrs),
    ...controlOwn({ id: this.id(), label: this.label(), labelledby: this.labelledby(), describedby: this.describedby() }),
    ...controlAttrs({ aria: this.aria(), invalid: this.wrong() }),
  }));
  protected readonly listAttrs = computed<Attrs>(() => given({ 'aria-label': ariaLabel(this.aria()) ?? this.label() }) as Attrs);
  protected readonly announcement = computed(() => comboboxAnnouncement(this.told()));
  protected readonly highlight = computed(() => comboboxHighlight(this.freeText(), this.multiple()));
  protected readonly search_ = searchReporter((text) => this.search.emit(text));
  protected readonly statusLine = (state: { status: ListStatus; count: number }) => comboboxStatus(state, this.freeText(), this.told());
  protected readonly rows = (items: unknown) => listRows(items as readonly ListEntry[]);
  protected readonly icons = (value: unknown): string[] => [chosenIcon(this.items(), value) ?? []].flat();
  protected readonly iconOf = (item: Item): string[] => (item.icon ? [item.icon] : []);
  protected readonly asItems = (items: unknown): readonly Item[] => items as readonly Item[];
  protected readonly asValues = (values: unknown): readonly string[] => values as readonly string[];
  /** Template only. Typed wide, so the class strings stay out of the published declarations. */
  protected readonly css: Readonly<Record<string, string>> = { ...CLASS, ...comboboxClass };
  protected readonly chevron = mountChevron;
  protected readonly check = mountCheck;
  protected readonly x = mountClose;
  protected readonly plus = mountPlus;
  protected readonly itemIcon = mountSvg;
  protected readonly anchor: { getBoundingClientRect: () => DOMRect };

  constructor() {
    super();
    const root = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    this.anchor = boxAnchor(() => root.querySelector('.fs-combo'));
    let unmount = () => {};
    afterNextRender(() => {
      adoptWith(...COMBOBOX_CSS)(root);
      unmount = mountCombobox(root);
    });
    inject(DestroyRef).onDestroy(() => unmount());
  }

  protected change(value: unknown): void {
    if (this.value() !== undefined && !this.multiple()) {
      this.picked.set({ value });
      afterNextRender(() => this.picked.set(null), { injector: this.injector });
    }
    this.report(this.value, this.valueChange, value as ValueOut<M>);
  }

  protected opened(open: boolean): void {
    this.openChange.emit(open);
    if (open) this.search_.opened();
  }

  protected create(event: { query: string; waitUntil: (promise: Promise<unknown>) => void }): void {
    event.waitUntil(Promise.resolve(this.onCreate()?.(event.query)));
  }
}
