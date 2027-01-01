import { useMessages } from '@flowact/angular/in-language';
import type { Attrs, SortableItem, SortableListMessages } from '@flowact/ui';
import { mountGrip, mountSortable, SORTABLE_LIST_CLASS, sortableHandleAttrs, type SortableHandle, type SortableListState } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { afterRenderEffect, booleanAttribute, Component, contentChild, DestroyRef, ElementRef, inject, input, output, TemplateRef, untracked, viewChild } from '@angular/core';
import { FsAttrs } from './attrs.ts';
import { FsMount } from './mount.ts';
import { given } from './part.ts';

/** `<ng-template let-item let-index="index">` inside draws a row. Without it the label shows. */
@Component({
  selector: 'fs-sortable-list',
  imports: [NgTemplateOutlet, FsAttrs, FsMount],
  template: `<div #root [class]="css.root"><ul [class]="css.list" role="list" [attr.aria-label]="label()">
    @for (item of items(); track item.value; let index = $index) {
      <li [class]="css.row"><button type="button" [class]="css.handle" [fsAttrs]="attrs(item)" [disabled]="disabled() || item.disabled === true"><span class="fs-icon-slot" [fsMount]="grip"></span></button><div [class]="css.body">@if (template(); as row) {<ng-container [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ $implicit: item, index }" />} @else {{{ item.label }}}</div></li>
    }
  </ul></div>`,
  host: { '[style.display]': `'block'`, '[style.min-width]': `'0'` },
})
export class SortableList<T extends SortableItem> {
  /** The rows in their order. */
  readonly items = input.required<readonly T[]>();
  readonly label = input.required<string>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<SortableListMessages>>();
  protected readonly told = useMessages('sortableList', () => this.messages());
  readonly itemsChange = output<T[]>();
  protected readonly template = contentChild<TemplateRef<{ $implicit: T; index: number }>>(TemplateRef);
  protected readonly css: Readonly<Record<string, string>> = SORTABLE_LIST_CLASS;
  protected readonly grip = mountGrip;
  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');

  constructor() {
    let handle: SortableHandle | undefined;
    const state = (): SortableListState => ({ ...given({ messages: this.told() }), items: this.items(), disabled: this.disabled(), onChange: (items) => this.itemsChange.emit(items as T[]) });
    afterRenderEffect(() => {
      const next = state();
      untracked(() => (handle ? handle.update(next) : (handle = mountSortable(this.root().nativeElement, next))));
    });
    inject(DestroyRef).onDestroy(() => handle?.destroy());
  }

  protected attrs(item: T): Attrs {
    return sortableHandleAttrs(item, this.told());
  }
}
