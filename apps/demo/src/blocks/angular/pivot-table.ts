import { Component, signal } from '@angular/core';
import {
  Field,
  NativeSelect,
  Stack,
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
import { euros, ORDERS } from './orders.ts';

const SIDES = [
  { value: 'customer', label: 'Customer' },
  { value: 'region', label: 'Region' },
  { value: 'state', label: 'State' },
];
const WHAT = [
  { value: 'sum', label: 'Sum' },
  { value: 'count', label: 'Orders' },
];
type Side = 'customer' | 'region' | 'state';

/** Choose what stands down the side, what stands on top, and what is added up. */
@Component({
  selector: 'app-pivot-table',
  imports: [
    Field,
    NativeSelect,
    Stack,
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
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="3" align="end" wrap>
        <div style="inline-size: 130px">
          <fs-field label="Down the side">
            <fs-native-select
              [items]="SIDES"
              [value]="down()"
              (valueChange)="onChange($event)"
            />
          </fs-field>
        </div>
        <div style="inline-size: 130px">
          <fs-field label="On top">
            <fs-native-select
              [items]="SIDES"
              [value]="over()"
              (valueChange)="onChange2($event)"
            />
          </fs-field>
        </div>
        <fs-toggle-group
          label="Add up"
          [items]="WHAT"
          [value]="[what()]"
          (valueChange)="addUp($event)"
          variant="segmented"
          [emptiable]="false"
        />
      </div>
      <div fsTableScroll label="Orders added up">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>
                {{ SIDES.find((one) => one.value === down())!.label }}
              </th>
              @for (name of names(over()); track name) {
                <th fsTableHead align="end">{{ name }}</th>
              }
              <th fsTableHead align="end">All</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (row of names(down()); track row) {
              <tr fsTableRow>
                <th fsTableHead scope="row">{{ row }}</th>
                @for (column of names(over()); track column) {
                  <td fsTableCell align="end">{{ show(value(row, column)) }}</td>
                }
                <td fsTableCell align="end">
                  <strong>{{ show(value(row)) }}</strong>
                </td>
              </tr>
            }
          </tbody>
          <tfoot fsTableFooter>
            <tr fsTableRow>
              <td fsTableCell>All</td>
              @for (column of names(over()); track column) {
                <td fsTableCell align="end">{{ show(value(undefined, column)) }}</td>
              }
              <td fsTableCell align="end">{{ show(value()) }}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  `,
})
export class PivotTable {
  protected readonly SIDES = SIDES;
  protected readonly WHAT = WHAT;
  protected readonly down = signal<Side>('region');
  protected readonly over = signal<Side>('state');
  protected readonly what = signal('sum');
  protected readonly names = (side: Side) =>
    [...new Set(ORDERS.map((one) => one[side]))].sort();
  protected readonly value = (row?: string, column?: string) => {
    const list = ORDERS.filter(
      (one) =>
        (!row || one[this.down()] === row) && (!column || one[this.over()] === column)
    );
    return this.what() === 'sum'
      ? list.reduce((sum, one) => sum + one.sum, 0)
      : list.length;
  };
  protected readonly show = (is: number) =>
    is ? (this.what() === 'sum' ? euros(is) : is) : '';
  // The two sides change places when one takes what the other has.
  protected readonly pick = (which: 'down' | 'over', next: Side) => {
    if (which === 'down') {
      if (next === this.over()) this.over.set(this.down());
      this.down.set(next);
    } else {
      if (next === this.down()) this.down.set(this.over());
      this.over.set(next);
    }
  };
  protected readonly onChange = (next: string) => this.pick('down', next as Side);
  protected readonly onChange2 = (next: string) => this.pick('over', next as Side);
  protected readonly addUp = ([next]: string[]) => {
    if (next) this.what.set(next);
  };
}
