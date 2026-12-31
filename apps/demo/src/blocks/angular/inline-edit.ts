import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Badge, Button, Stack, Text, toast } from '@flowact/ui-angular';
import { Grid } from '@flowact/angular';
import { createStore } from '@flowact/data';
import type { ColumnDef } from '@flowact/grid';
import { euros, type Order, ORDERS } from './orders.ts';

const columns: ColumnDef<Order>[] = [
  { id: 'id', header: 'Order', width: 100, value: (one) => one.id },
  {
    id: 'customer',
    header: 'Customer',
    width: 220,
    value: (one) => one.customer,
    set: (one, name) => ({ ...one, customer: String(name) }),
  },
  { id: 'region', header: 'Region', width: 140, value: (one) => one.region },
  {
    id: 'sum',
    header: 'Sum',
    width: 140,
    align: 'end',
    type: 'number',
    value: (one) => one.sum,
    set: (one, sum) => ({ ...one, sum: Number(sum) }),
    format: (sum) => euros(Number(sum)),
  },
];

/** Change cells in place. A bar counts what is not saved yet, and saves or drops all of it. */
@Component({
  selector: 'app-inline-edit',
  imports: [Badge, Button, Grid, Stack, Text],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 610px; margin-inline: auto">
      <div style="height: 320px">
        <fs-grid [source]="store" [columns]="columns" [rowHeight]="38" label="Orders" />
      </div>
      <div
        fsStack
        direction="row"
        [gap]="2"
        align="center"
        justify="between"
        wrap
        style="min-block-size: 40px"
      >
        <p fsText role="status">
          @if (changed().length) {
            <span fsBadge tone="warning">{{ changed().length }}</span>
            not saved: {{ text() }}{{ changed().length > 3 ? ' and more' : '' }}
          } @else {
            Double-click a customer or a sum to change it.
          }
        </p>
        <div fsStack direction="row" [gap]="2">
          <button fsButton [disabled]="!changed().length" (press)="drop()">Drop</button>
          <button
            fsButton
            variant="primary"
            [disabled]="!changed().length"
            (press)="save()"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  `,
})
export class InlineEdit {
  protected readonly columns = columns;
  protected readonly saved = signal<readonly Order[]>(ORDERS);
  protected readonly store = createStore<Order>({
    getId: (one) => one.id,
    records: ORDERS,
    historyLimit: 100,
  });
  private readonly version = signal(0);
  protected readonly changed = computed(() =>
    this.saved().filter((one) => {
      const now = this.live().get(one.id)!;
      return now.customer !== one.customer || now.sum !== one.sum;
    })
  );
  protected readonly save = () => {
    const changedBefore = this.changed();
    this.saved.set(this.store.ids().map((id) => this.store.get(id)!));
    toast.success(
      `${changedBefore.length} ${changedBefore.length === 1 ? 'order' : 'orders'} saved`
    );
  };
  protected readonly drop = () =>
    this.store.transact((draft) =>
      this.changed().forEach(({ id, customer, sum }) =>
        draft.update(id, { customer, sum })
      )
    );
  // The store as it is now: what reads it here is drawn again when it changes.
  protected readonly live = () => (this.version(), this.store);
  protected readonly text = computed(() =>
    this.changed()
      .slice(0, 3)
      .map(({ id }) => id)
      .join(', ')
  );

  constructor() {
    inject(DestroyRef).onDestroy(
      this.store.subscribe(() => this.version.update((now) => now + 1))
    );
  }
}
