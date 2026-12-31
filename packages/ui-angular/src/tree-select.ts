import { INNER_BUTTON, inputAttrs, mountChevron, mountClear, mountPopover, mountTreeSelect, POPOVER_CLASS, TREE_SELECT_CLASS, TREE_SELECT_MESSAGES, treeSelectAttrs, treeSelectExpanded, treeSelectTakes, treeSelectText, type Attrs, type FieldSize, type TreeSelectHandle, type TreeSelectMessages, type TreeSelectProps } from '@flowact/ui';
import { booleanAttribute, Component, computed, effect, ElementRef, input, output, signal, untracked, viewChild } from '@angular/core';
import { Input as UiInput } from '@ui-sdk/angular/input';
import { Popover, PopoverContent } from '@ui-sdk/angular/popover';
import { FsAttrs } from './attrs.ts';
import { FormControlInputs, mounted, NONE } from './form-control.ts';
import { FsMount } from './mount.ts';
import { TreeView, type TreeViewItem } from './tree-view.ts';

@Component({
  selector: 'fs-tree-select',
  imports: [UiInput, Popover, PopoverContent, TreeView, FsAttrs, FsMount],
  template: `<div #root [class]="css.root">
    <div [class]="css.field" [fsAttrs]="look()">
      <input uiInput [class]="css.input" autocomplete="off" [value]="text()" [disabled]="disabled()" readOnly [fsAttrs]="attrs()" />
      @if (clearable() && current().length > 0 && !disabled() && !readOnly()) {<button type="button" class="fs-btn" [fsAttrs]="small" [attr.aria-label]="words().clear" (click)="clear()"><span class="fs-select-chev" [fsMount]="cross"></span></button>}
      <span class="fs-select-chev" [fsMount]="chevron"></span>
    </div>
    <ng-container uiPopover [open]="open()" (openChange)="open.set($event)">
      <div *uiPopoverContent="$any(place)" [class]="popup" data-width="trigger" [attr.aria-label]="words().options"><div [class]="body" [fsMount]="adopt">
        @if (multiple()) {
          <fs-tree-view [aria]="{ id: tree }" [items]="items()" [label]="words().options" selection="none" checkable [checkStrategy]="checkStrategy()" [checked]="current()" (checkedChange)="put($event)" [defaultExpanded]="expanded()" [loadChildren]="loadChildren()" [lines]="lines()" [messages]="messages()" />
        } @else {
          <fs-tree-view [aria]="{ id: tree }" [items]="items()" [label]="words().options" [value]="current()" (valueChange)="choose($event)" (action)="act($event.value)" [expandOnPress]="leavesOnly()" [defaultExpanded]="expanded()" [loadChildren]="loadChildren()" [lines]="lines()" [messages]="messages()" />
        }
      </div></div>
    </ng-container>
  </div>`,
  host: { '[style.display]': `'contents'` },
})
export class TreeSelect extends FormControlInputs {
  readonly items = input.required<readonly TreeViewItem[]>();
  readonly value = input<readonly string[]>();
  readonly defaultValue = input<readonly string[]>(NONE);
  readonly valueChange = output<string[]>();
  readonly multiple = input(false, { transform: booleanAttribute });
  readonly checkStrategy = input<NonNullable<TreeSelectProps['checkStrategy']>>('leaf');
  readonly leavesOnly = input(false, { transform: booleanAttribute });
  readonly labelFor = input<(value: string) => string | undefined>();
  readonly defaultExpanded = input<readonly string[]>();
  readonly loadChildren = input<TreeSelectProps['loadChildren']>();
  readonly lines = input(false, { transform: booleanAttribute });
  readonly clearable = input(false, { transform: booleanAttribute });
  readonly placeholder = input<string>();
  readonly size = input<FieldSize>();
  readonly required = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<TreeSelectMessages>>();
  private readonly now = this.filled(this.value, () => NONE);
  /** Undefined until it changes, so the default shows. */
  private readonly kept = signal<readonly string[] | undefined>(undefined);
  protected readonly open = signal(false);
  protected readonly current = computed<readonly string[]>(() => this.now() ?? this.kept() ?? this.defaultValue());
  protected readonly words = computed(() => ({ ...TREE_SELECT_MESSAGES, ...this.messages() }));
  protected readonly text = computed(() => treeSelectText({ items: this.items(), labelFor: this.labelFor() }, this.current()));
  protected readonly look = computed<Attrs>(() => ({ ...inputAttrs({ size: this.size() }), 'data-readonly': this.readOnly() || undefined }));
  protected readonly attrs = computed<Attrs>(() => ({ placeholder: this.placeholder() ?? this.words().placeholder, ...treeSelectAttrs(this.open(), this.wrong()), ...this.aria() }));
  protected readonly css: Readonly<Record<string, string>> = TREE_SELECT_CLASS;
  protected readonly popup: string = `${POPOVER_CLASS.popover} ${TREE_SELECT_CLASS.popup}`;
  protected readonly body: string = POPOVER_CLASS.body;
  protected tree = '';
  protected readonly small = INNER_BUTTON;
  protected readonly cross = mountClear;
  protected readonly chevron = mountChevron;
  protected readonly adopt = mountPopover;
  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');
  protected readonly place: object = { align: 'start', sideOffset: 4, anchor: { getBoundingClientRect: () => this.root().nativeElement.getBoundingClientRect() }, finalFocus: () => this.control() };

  constructor() {
    super();
    let handle: TreeSelectHandle | undefined;
    const read = () => ({ values: this.current(), text: this.text(), open: this.open(), name: this.name(), form: this.form(), required: this.required(), readOnly: this.readOnly() });
    mounted(() => {
      const own = (handle = mountTreeSelect(this.root().nativeElement, () => untracked(read), { open: (next) => this.open.set(next), reset: () => this.put(this.defaultValue()) }));
      this.tree = own.id;
      return () => own.destroy();
    });
    effect(() => {
      read();
      this.disabled();
      untracked(() => handle?.update());
    });
  }

  /** Read as the popover opens, and not again while the choice changes. */
  protected expanded(): string[] {
    return untracked(() => treeSelectExpanded(this.items(), this.current(), this.defaultExpanded()));
  }
  protected put(next: readonly string[]): void {
    this.kept.set(next);
    this.report(this.value, this.valueChange, [...next]);
  }
  protected choose(next: string[]): void {
    if (next[0] !== undefined && this.takes(next[0])) this.put(next);
  }
  protected act(one: string): void {
    if (this.takes(one)) this.open.set(false);
  }
  protected clear(): void {
    this.put([]);
    this.control()?.focus();
  }
  private takes(one: string): boolean {
    return treeSelectTakes({ items: this.items(), leavesOnly: this.leavesOnly() }, one);
  }
  private control(): HTMLInputElement | null {
    return this.root().nativeElement.querySelector('input');
  }
}
