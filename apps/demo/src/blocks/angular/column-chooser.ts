import { Component, computed, signal } from '@angular/core';
import { Button, Checkbox, Popover, Stack, Trigger } from '@flowact/ui-angular';
import { Grid } from '@flowact/angular';
import { createStore } from '@flowact/data';
import type { ColumnDef } from '@flowact/grid';
import { dayText, euros, type Order, ORDERS } from './orders.ts';

const store = createStore<Order>({ getId: (one) => one.id, records: ORDERS });
const ALL: readonly ColumnDef<Order>[] = [
  { id: 'id', header: 'Order', width: 170, value: (one) => one.id },
  { id: 'customer', header: 'Customer', width: 280, value: (one) => one.customer },
  {
    id: 'day',
    header: 'Day',
    width: 170,
    value: (one) => one.day,
    format: (day) => dayText(String(day)),
  },
  { id: 'state', header: 'State', width: 170, value: (one) => one.state },
  { id: 'region', header: 'Region', width: 170, value: (one) => one.region },
  {
    id: 'sum',
    header: 'Sum',
    width: 170,
    align: 'end',
    value: (one) => one.sum,
    format: (sum) => euros(Number(sum)),
  },
];
const FIRST = ALL.map(({ id, header }) => ({
  id,
  header: String(header),
  on: id !== 'region',
}));

/** Shows, hides, and orders the columns of a grid. */
@Component({
  selector: 'app-column-chooser',
  imports: [Button, Checkbox, Grid, Popover, Stack, Trigger],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" justify="end">
        <button fsButton [fsTrigger]="popover">
          Columns, {{ columns().length }} of {{ ALL.length }}
        </button>
        <fs-popover #popover title="Columns" align="end">
          <div fsStack [gap]="1">
            @for (row of list(); track row.id; let i = $index) {
              <div fsStack direction="row" align="center" [gap]="1">
                <div style="flex: 1; min-inline-size: 150px">
                  <fs-checkbox
                    [label]="row.header"
                    [checked]="row.on"
                    [disabled]="row.on && columns().length === 1"
                    (checkedChange)="onChange(row.id, $event)"
                  />
                </div>
                <button
                  fsButton
                  size="sm"
                  variant="ghost"
                  label="{{ row.header }} earlier"
                  [disabled]="i === 0"
                  (press)="move(i, -1)"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path d="M6 15l6-6 6 6" />
                  </svg>
                </button>
                <button
                  fsButton
                  size="sm"
                  variant="ghost"
                  label="{{ row.header }} later"
                  [disabled]="i === list().length - 1"
                  (press)="move(i, 1)"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>
              </div>
            }
            <button fsButton variant="ghost" (press)="list.set(FIRST)">
              Back to the first order
            </button>
          </div>
        </fs-popover>
      </div>
      <div style="height: 300px">
        <fs-grid
          [source]="store"
          [columns]="columns()"
          [rowHeight]="36"
          locale="en-US"
          label="Orders"
        />
      </div>
    </div>
  `,
})
export class ColumnChooser {
  protected readonly FIRST = FIRST;
  protected readonly ALL = ALL;
  protected readonly store = store;
  protected readonly list = signal(FIRST);
  protected readonly columns = computed(() =>
    this.list()
      .filter(({ on }) => on)
      .map(({ id }) => ALL.find((one) => one.id === id)!)
  );
  protected readonly move = (i: number, by: number) => {
    this.list.set(
      this.list().map((one, at) =>
        at === i ? this.list()[i + by]! : at === i + by ? this.list()[i]! : one
      )
    );
  };
  protected readonly onChange = (id: string, next: boolean) => {
    this.list.set(
      this.list().map((one) => (one.id === id ? { ...one, on: next } : one))
    );
  };
}
