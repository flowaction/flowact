import type { Attrs, VirtualController, VirtualScrollerProps } from '@flowact/ui';
import { firstRows, mountVirtual, rowAttrs, rowKey, VIRTUAL_CLASS, virtualAttrs, type VirtualHandle } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { afterRenderEffect, Component, computed, contentChild, DestroyRef, inject, input, output, signal, TemplateRef, untracked } from '@angular/core';
import { FsAttrs } from './attrs.ts';
import { drawAttrs, given } from './part.ts';

/** Thousands of rows of any height, with only those in view in the page. `<ng-template let-item let-index="index">` inside draws one row. */
@Component({
  selector: 'fs-virtual-scroller',
  imports: [NgTemplateOutlet, FsAttrs],
  template: `<div [class]="css.canvas" role="presentation">
    @for (row of shown(); track row.key) {
      <div [class]="css.row" [fsAttrs]="attrs(row.index)"><ng-container [ngTemplateOutlet]="template()" [ngTemplateOutletContext]="{ $implicit: row.item, index: row.index }" /></div>
    }
  </div>`,
  host: { class: 'fs-virtual', '[style.display]': `'block'` },
})
export class VirtualScroller<T> {
  readonly items = input.required<readonly T[]>();
  readonly label = input.required<string>();
  readonly itemKey = input<(item: T, index: number) => string | number>();
  readonly estimate = input<number | ((item: T, index: number) => number)>();
  readonly gap = input<number>();
  readonly overscan = input<number>();
  readonly height = input<number>();
  readonly initialIndex = input<number>();
  readonly controller = input<VirtualController>();
  readonly endReached = output<void>();
  readonly rangeChange = output<{ start: number; end: number }>();
  protected readonly template = contentChild.required<TemplateRef<{ $implicit: T; index: number }>>(TemplateRef);
  protected readonly css: Readonly<Record<string, string>> = VIRTUAL_CLASS;
  private readonly rows = signal<readonly number[] | undefined>(undefined);
  protected readonly shown = computed(() => {
    const items = this.items();
    const props = { items, ...given({ itemKey: this.itemKey() }) };
    return (this.rows() ?? firstRows(items.length)).filter((index) => index < items.length).map((index) => ({ index, item: items[index] as T, key: rowKey(props, index) }));
  });

  constructor() {
    const element = drawAttrs(() => virtualAttrs(this.label()));
    let handle: VirtualHandle<T> | undefined;
    const state = (): VirtualScrollerProps<T> => ({
      items: this.items(),
      label: this.label(),
      ...given({ itemKey: this.itemKey(), estimate: this.estimate(), gap: this.gap(), overscan: this.overscan(), height: this.height(), initialIndex: this.initialIndex(), controller: this.controller() }),
      onEndReached: () => this.endReached.emit(),
      onRangeChange: (range) => this.rangeChange.emit(range),
    });
    // The mount asks for rows too. It runs here, after `shown` is read, so those rows are placed once they are drawn.
    afterRenderEffect(() => {
      this.shown();
      const next = state();
      untracked(() => (handle ? handle.update(next) : (handle = mountVirtual(element, next, (rows) => this.rows.set(rows)))));
    });
    inject(DestroyRef).onDestroy(() => handle?.destroy());
  }

  protected attrs(index: number): Attrs {
    return rowAttrs(index, this.items().length);
  }
}
