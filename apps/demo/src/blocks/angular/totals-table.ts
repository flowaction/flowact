import { Component, computed, signal } from '@angular/core';
import {
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  ToggleGroup,
} from '@flowact/ui-angular';
import { euros, type Order, ORDERS } from './orders.ts';

const BY = [
  { value: 'region', label: 'Region' },
  { value: 'state', label: 'State' },
  { value: 'customer', label: 'Customer' },
] as const;
const total = (list: readonly Order[]) => list.reduce((sum, one) => sum + one.sum, 0);

/** Rows in groups, with the sum of each group and of all. */
@Component({
  selector: 'app-totals-table',
  imports: [
    Stack,
    Switch,
    Table,
    TableBody,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    ToggleGroup,
  ],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 720px; margin-inline: auto">
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <fs-toggle-group
          label="Group by"
          size="sm"
          [items]="BY"
          [value]="[by()]"
          (valueChange)="groupBy($event)"
          variant="segmented"
          [emptiable]="false"
        />
        <fs-switch label="Only late ones" [(checked)]="late" />
      </div>
      <div fsTableScroll label="Orders in groups">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>{{ text() }}</th>
              <th fsTableHead align="end">Orders</th>
              <th fsTableHead align="end">Middle</th>
              <th fsTableHead align="end">Sum</th>
              <th fsTableHead align="end">Share</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (row of groups(); track row[0]) {
              <tr fsTableRow>
                <td fsTableCell>{{ row[0] }}</td>
                <td fsTableCell align="end">{{ row[1].length }}</td>
                <td fsTableCell align="end">
                  {{ euros(total(row[1]) / row[1].length) }}
                </td>
                <td fsTableCell align="end">{{ euros(total(row[1])) }}</td>
                <td fsTableCell align="end">{{ shown(row[1]) }}%</td>
              </tr>
            }
          </tbody>
          <tfoot fsTableFooter>
            <tr fsTableRow>
              <td fsTableCell>All</td>
              <td fsTableCell align="end">{{ orders().length }}</td>
              <td fsTableCell align="end">
                {{ euros(total(orders()) / orders().length) }}
              </td>
              <td fsTableCell align="end">{{ euros(total(orders())) }}</td>
              <td fsTableCell align="end">100%</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  `,
})
export class TotalsTable {
  protected readonly BY = BY;
  protected readonly euros = euros;
  protected readonly total = total;
  protected readonly by = signal<'region' | 'state' | 'customer'>('region');
  protected readonly late = signal(false);
  protected readonly orders = computed(() =>
    ORDERS.filter((one) => !this.late() || one.state === 'Late')
  );
  protected readonly groups = computed(() =>
    [...new Set(this.orders().map((one) => one[this.by()]))]
      .map(
        (name) =>
          [name, this.orders().filter((one) => one[this.by()] === name)] as const
      )
      .sort(([, a], [, b]) => total(b) - total(a))
  );
  protected readonly groupBy = ([next]: string[]) => {
    if (next) this.by.set(next as 'region' | 'state' | 'customer');
  };
  protected readonly text = computed(
    () => BY.find(({ value }) => value === this.by())!.label
  );
  protected readonly shown = (list: Order[]) =>
    Math.round((total(list) / total(this.orders())) * 100);
}
