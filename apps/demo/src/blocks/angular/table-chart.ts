import { Component, computed, signal } from '@angular/core';
import {
  Checkbox,
  Empty,
  EmptyTitle,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { bar } from '@flowact/chart';
import { euros, type Order, ORDERS } from './orders.ts';

const X = [{ field: 'id' as const }];
const Y = [{ min: 0, size: 60, format: (sum: unknown) => euros(Number(sum)) }];
const SERIES = [
  bar<Order>({ value: 'sum', label: 'Sum', radius: 3, labels: (sum) => euros(sum) }),
];
const ROWS = ORDERS.slice(0, 7);

/** Tick rows, and they are the bars above the table. */
@Component({
  selector: 'app-table-chart',
  imports: [
    Checkbox,
    Empty,
    EmptyTitle,
    Plot,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
  ],
  template: `
    <div fsStack [gap]="4">
      @if (shown().length) {
        <fs-plot
          [dataset]="shown()"
          label="Sum of the chosen orders"
          [x]="X"
          [y]="Y"
          [series]="SERIES"
          [legend]="false"
        />
      } @else {
        <div fsEmpty><div fsEmptyTitle>Tick a row to see it here</div></div>
      }
      <div fsTableScroll label="Orders">
        <table fsTable size="sm" style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>
                <fs-checkbox
                  [checked]="shown().length === ROWS.length"
                  [indeterminate]="shown().length > 0 && shown().length < ROWS.length"
                  (checkedChange)="allOrders($event)"
                  [aria]="{ 'aria-label': 'All orders' }"
                />
              </th>
              <th fsTableHead>Order</th>
              <th fsTableHead>Customer</th>
              <th fsTableHead>Region</th>
              <th fsTableHead align="end">Sum</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (one of ROWS; track one.id) {
              <tr fsTableRow [attr.data-selected]="ids().includes(one.id) || undefined">
                <td fsTableCell>
                  <fs-checkbox
                    [checked]="ids().includes(one.id)"
                    (checkedChange)="order(one, $event)"
                    [aria]="{ 'aria-label': 'Order ' + one.id }"
                  />
                </td>
                <td fsTableCell>{{ one.id }}</td>
                <td fsTableCell>{{ one.customer }}</td>
                <td fsTableCell>{{ one.region }}</td>
                <td fsTableCell align="end">{{ euros(one.sum) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class TableChart {
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly SERIES = SERIES;
  protected readonly ROWS = ROWS;
  protected readonly euros = euros;
  protected readonly ids = signal<readonly string[]>([
    'A-2041',
    'A-2043',
    'A-2044',
    'A-2046',
  ]);
  protected readonly shown = computed(() =>
    ROWS.filter(({ id }) => this.ids().includes(id))
  );
  protected readonly allOrders = (on: boolean) => {
    this.ids.set(on ? ROWS.map(({ id }) => id) : []);
  };
  protected readonly order = (one: Order, on: boolean) => {
    this.ids.set(
      on ? [...this.ids(), one.id] : this.ids().filter((id) => id !== one.id)
    );
  };
}
