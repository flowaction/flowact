import { useMessages } from '@flowact/angular/in-language';
import { mountChevron, type Attrs, type FieldSize, type TreeSelectMessages, type TreeSelectProps } from '@flowact/ui';
import { INNER_BUTTON, inputAttrs, mountClear, mountPopover, mountSearch, mountTreeSearch, mountTreeSelect, POPOVER_CLASS, TREE_SELECT_CLASS, TREE_SELECT_MESSAGES, treeSearch, treeSearchStatus, treeSelectAttrs, treeSelectExpanded, treeSelectMerge, treeSelectTakes, treeSelectText, type TreeSelectHandle } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, effect, ElementRef, input, output, signal, untracked, viewChild } from '@angular/core';
import { Input as UiInput } from '@ui-sdk/angular/input';
import { Popover, PopoverContent } from '@ui-sdk/angular/popover';
import { FsAttrs } from './attrs.ts';
import { FormControlInputs, mounted, NONE } from './form-control.ts';
import { FsMount } from './mount.ts';
import { TreeView, type TreeViewItem } from './tree-view.ts';

@Component({
  selector: 'fs-tree-select',
  imports: [UiInput, Popover, PopoverContent, TreeView, FsAttrs, FsMount, NgTemplateOutlet],
  template: `<div #root [class]="css.root">
    <div [class]="css.field" [fsAttrs]="look()">
      <input uiInput [class]="css.input" autocomplete="off" [value]="text()" [disabled]="disabled()" readOnly [fsAttrs]="attrs()" />
      @if (clearable() && current().length > 0 && !disabled() && !readOnly()) {<button type="button" class="fs-btn" [fsAttrs]="small" [attr.aria-label]="words().clear" (click)="clear()"><span class="fs-select-chev" [fsMount]="cross"></span></button>}
      <span class="fs-select-chev" [fsMount]="chevron"></span>
    </div>
    <ng-container uiPopover [open]="open()" (openChange)="open.set($event)">
      <div *uiPopoverContent="$any(place)" [class]="popup" data-width="trigger" [attr.aria-label]="words().options"><div [class]="body" [fsMount]="adopt">
        @if (searchable()) {
          <div [class]="css.search" [fsMount]="keys">
            <div [class]="css.box"><div [class]="css.group" data-size="sm">
              <span class="fs-icon fs-icon-slot" [fsMount]="glass"></span>
              <!-- Not the kit's Input, which would take the name and the error of a Field around this. -->
              <input #box type="search" [class]="css.input" autocomplete="off" [attr.aria-label]="words().search" [value]="query()" (input)="query.set(box.value)" />
            </div></div>
            <div role="status" [class]="css.status" [attr.data-empty]="found()?.count === 0 ? '' : null">{{ status() }}</div>
            <div [hidden]="found()?.count === 0">@for (one of [found() ? query() : '']; track one) {<ng-container [ngTemplateOutlet]="all" />}</div>
          </div>
        } @else {<ng-container [ngTemplateOutlet]="all" />}
      </div></div>
    </ng-container>
    <ng-template #all>
        @if (multiple()) {
          <fs-tree-view [aria]="{ id: tree }" [items]="found()?.items ?? items()" [label]="words().options" selection="none" checkable [checkStrategy]="merges() ? 'leaf' : checkStrategy()" [checked]="current()" (checkedChange)="check($event)" [defaultExpanded]="expanded()" [loadChildren]="loadChildren()" [lines]="lines()" [messages]="told()" />
        } @else {
          <fs-tree-view [aria]="{ id: tree }" [items]="found()?.items ?? items()" [label]="words().options" [value]="current()" (valueChange)="choose($event)" (action)="act($event.value)" [expandOnPress]="leavesOnly()" [defaultExpanded]="expanded()" [loadChildren]="loadChildren()" [lines]="lines()" [messages]="told()" />
        }
    </ng-template>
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
  readonly searchable = input(false, { transform: booleanAttribute });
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
  protected readonly told = useMessages('treeSelect', () => this.messages());
  private readonly now = this.filled(this.value, () => NONE);
  /** Undefined until it changes, so the default shows. */
  private readonly kept = signal<readonly string[] | undefined>(undefined);
  protected readonly open = signal(false);
  protected readonly query = signal('');
  protected readonly found = computed(() => (this.searchable() && this.query().trim() !== '' ? treeSearch(this.items(), this.query()) : undefined));
  /** Whether what is checked in the tree has to be put together with what the search hides. */
  protected readonly merges = computed(() => this.found() !== undefined && this.checkStrategy() !== 'independent');
  protected readonly status = computed(() => treeSearchStatus(this.query(), this.found()?.count ?? 0, this.told()));
  protected readonly keys = mountTreeSearch;
  protected readonly glass = mountSearch;
  protected readonly current = computed<readonly string[]>(() => this.now() ?? this.kept() ?? this.defaultValue());
  protected readonly words = computed(() => ({ ...TREE_SELECT_MESSAGES, ...this.told() }));
  protected readonly text = computed(() => treeSelectText({ items: this.items(), labelFor: this.labelFor() }, this.current()));
  protected readonly look = computed<Attrs>(() => ({ ...inputAttrs({ size: this.size() }), 'data-readonly': this.readOnly() || undefined }));
  protected readonly attrs = computed<Attrs>(() => ({ placeholder: this.placeholder() ?? this.words().placeholder, ...treeSelectAttrs(this.open(), this.wrong(), this.searchable()), ...this.aria() }));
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
      const own = (handle = mountTreeSelect(this.root().nativeElement, () => untracked(read), { open: (next) => (next && this.query.set(''), this.open.set(next)), reset: () => this.put(this.defaultValue()) }));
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
    return untracked(() => this.found()?.expanded ?? treeSelectExpanded(this.items(), this.current(), this.defaultExpanded()));
  }
  protected put(next: readonly string[]): void {
    this.kept.set(next);
    this.report(this.value, this.valueChange, [...next]);
  }
  protected check(next: string[]): void {
    this.put(this.merges() ? treeSelectMerge(this.items(), this.found()!.items, this.current(), next, this.checkStrategy()) : next);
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
