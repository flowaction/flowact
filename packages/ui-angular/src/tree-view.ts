import { useMessages } from '@flowact/angular/in-language';
import { mountCheck, type Attrs, type TreeViewItem as Item, type TreeViewMessages, type TreeViewProps } from '@flowact/ui';
import { adoptWith, fromTreeValue, mountMinus, mountNext, mountTreeForm, TREE_VIEW_MESSAGES, TREE_VIEW_STYLE, toTreeValue, treeAnnouncement, treeClass } from '@flowact/ui/internal';
import { afterNextRender, booleanAttribute, Component, computed, DestroyRef, ElementRef, forwardRef, inject, input, output, viewChild } from '@angular/core';
import { createTreeController, Tree, TreeGroup, TreeItem, TreeItemCheckbox, TreeItemIndicator, TreeItemLabel } from '@ui-sdk/angular/tree';
import { FsAttrs } from './attrs.ts';
import { type IconSource, ItemIcon } from './item-icon.ts';
import { FsMount } from './mount.ts';

/** `icon` is SVG path data or trusted markup as text, or a template. */
export type TreeViewItem = Item<IconSource>;

/** What a row holds. It sits on the label itself, because the rules name the children of the row. */
@Component({
  selector: '[fsTreeRow]',
  imports: [TreeItemCheckbox, TreeItemIndicator, FsMount, ItemIcon],
  template: `@if (item().children) {<span uiTreeItemIndicator class="fs-tree-toggle"><span class="fs-tree-arrow" [fsMount]="arrow"></span><span class="fs-spinner" data-size="sm"></span></span>}@if (checkable()) {<span uiTreeItemCheckbox class="fs-check"><span class="is-on" [fsMount]="check"></span><span class="is-mixed" [fsMount]="minus"></span></span>}@if (item().icon; as own) {<fs-item-icon [icon]="own" />}<span class="fs-tree-text">{{ item().label }}</span>@if (item().children) {<span class="fs-tree-failed">{{ failed() }}</span>}`,
})
export class TreeRow {
  readonly item = input.required<TreeViewItem>({ alias: 'fsTreeRow' });
  readonly checkable = input.required<boolean>();
  readonly failed = input.required<string>();
  protected readonly arrow: (el: Element) => void = mountNext;
  protected readonly check: (el: Element) => void = mountCheck;
  protected readonly minus: (el: Element) => void = mountMinus;
}

/** The items of one level. */
@Component({
  selector: 'fs-tree-rows',
  imports: [TreeItem, TreeItemLabel, TreeGroup, TreeRow, forwardRef(() => TreeRows)],
  template: `@for (item of items(); track item.value) {
    <div uiTreeItem class="fs-tree-item" [value]="item.value" [label]="item.label" [branch]="item.children !== undefined" [disabled]="item.disabled ?? false">
      @if (item.href !== undefined && !item.disabled && !off()) {
        <a uiTreeItemLabel class="fs-item fs-tree-row" [attr.href]="item.href" [fsTreeRow]="item" [checkable]="checkable()" [failed]="failed()"></a>
      } @else {
        <span uiTreeItemLabel class="fs-item fs-tree-row" [fsTreeRow]="item" [checkable]="checkable()" [failed]="failed()"></span>
      }
      @if (item.children?.length) {
        <div uiTreeGroup class="fs-tree-group"><fs-tree-rows [items]="item.children!" [checkable]="checkable()" [failed]="failed()" [off]="off()" /></div>
      }
    </div>
  }`,
  host: { '[style.display]': `'contents'` },
})
export class TreeRows {
  readonly items = input.required<readonly TreeViewItem[]>();
  readonly checkable = input.required<boolean>();
  readonly failed = input.required<string>();
  /** The whole tree is disabled. */
  readonly off = input.required<boolean>();
}

@Component({
  selector: 'fs-tree-view',
  imports: [Tree, TreeRows, FsAttrs],
  template: `<div
    uiTree
    #tree
    [class]="css()"
    [fsAttrs]="attrs()"
    [items]="$any(items())"
    [mode]="selection()"
    [value]="$any(single())"
    [defaultValue]="$any(first())"
    (valueChange)="valueChange.emit(list($any($event)))"
    [activation]="activation()"
    [checkable]="checkable()"
    [checked]="$any(checked())"
    [defaultChecked]="$any(defaultChecked())"
    (checkedChange)="checkedChange.emit($event)"
    [checkStrategy]="checkStrategy()"
    [expanded]="$any(expanded())"
    [defaultExpanded]="$any(defaultExpanded())"
    (expandedChange)="expandedChange.emit($event)"
    [expandOnPress]="expandOnPress()"
    [loadChildren]="$any(loadChildren())"
    [current]="current()"
    (action)="action.emit({ value: $event.value, event: $event.event })"
    [disabled]="disabled()"
    [keepMounted]="keepMounted()"
    [controller]="controller"
    [announcement]="announcement()"
  ><fs-tree-rows [items]="items()" [checkable]="checkable()" [failed]="failed()" [off]="disabled()" /></div>`,
  host: { '[style.display]': `'block'`, '[style.min-width]': `'0'` },
})
export class TreeView {
  readonly items = input.required<readonly TreeViewItem[]>();
  readonly label = input.required<string>();
  readonly selection = input<'single' | 'multiple' | 'none'>('single');
  readonly value = input<readonly string[]>();
  readonly defaultValue = input<readonly string[]>();
  readonly activation = input<'automatic' | 'manual'>('manual');
  readonly checkable = input(false, { transform: booleanAttribute });
  readonly checked = input<readonly string[]>();
  readonly defaultChecked = input<readonly string[]>();
  readonly checkStrategy = input<NonNullable<TreeViewProps['checkStrategy']>>('leaf');
  readonly expanded = input<readonly string[]>();
  readonly defaultExpanded = input<readonly string[]>();
  readonly expandOnPress = input(true, { transform: booleanAttribute });
  readonly loadChildren = input<TreeViewProps['loadChildren']>();
  readonly current = input<string | null>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly keepMounted = input(false, { transform: booleanAttribute });
  readonly size = input<'sm' | 'md'>();
  readonly lines = input(false, { transform: booleanAttribute });
  readonly name = input<string>();
  readonly messages = input<Partial<TreeViewMessages>>();
  protected readonly told = useMessages('treeView', () => this.messages());
  /** More attributes for the tree element. */
  readonly aria = input<Attrs>({});
  readonly valueChange = output<string[]>();
  readonly checkedChange = output<string[]>();
  readonly expandedChange = output<string[]>();
  /** A press or Enter, also on a link: call `event.preventDefault()` and hand the address to a router. */
  readonly action = output<{ value: string; event: Event | undefined }>();
  protected readonly controller: ReturnType<typeof createTreeController> = createTreeController();
  protected readonly css = computed(() => treeClass(this.lines()));
  protected readonly attrs = computed<Attrs>(() => ({ ...this.aria(), 'aria-label': this.label(), 'data-size': this.size() === 'md' ? undefined : this.size() }));
  protected readonly single = computed(() => toTreeValue(this.selection(), this.value()));
  protected readonly first = computed(() => toTreeValue(this.selection(), this.defaultValue()));
  protected readonly failed = computed(() => this.told()?.failed ?? TREE_VIEW_MESSAGES.failed);
  protected readonly announcement = computed(() => treeAnnouncement(this.told()));
  protected readonly list: typeof fromTreeValue = fromTreeValue;
  private readonly tree = viewChild.required('tree', { read: ElementRef<HTMLElement> });

  constructor() {
    let stop = () => {};
    afterNextRender(() => {
      const element = this.tree().nativeElement;
      adoptWith(...TREE_VIEW_STYLE)(element);
      stop = mountTreeForm(
        element,
        () => ({ name: this.name(), disabled: this.disabled(), values: this.checkable() ? this.controller.getChecked() : fromTreeValue(this.controller.getValue()) }),
        () => {
          if (this.checkable()) this.controller.setChecked([...(this.defaultChecked() ?? [])]);
          if (this.selection() !== 'none') this.controller.setValue(toTreeValue(this.selection(), this.defaultValue() ?? []) ?? null);
        },
      );
    });
    inject(DestroyRef).onDestroy(() => stop());
  }
}
