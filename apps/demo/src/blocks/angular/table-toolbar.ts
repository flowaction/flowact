import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  DropdownMenu,
  Empty,
  EmptyActions,
  EmptyTitle,
  SearchInput,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  toast,
  Trigger,
} from '@flowact/ui-angular';
import { dayText, euros, ORDERS, TONE } from './orders.ts';

const STATES = ['Open', 'Packed', 'Sent', 'Late'].map((value) => ({
  value,
  label: value,
}));
const FORMATS = [
  { value: 'Excel', label: 'Excel file' },
  { value: 'CSV', label: 'CSV file' },
];

/** Search, a filter, and an export over a table, with the count of what is left. */
@Component({
  selector: 'app-table-toolbar',
  imports: [
    Badge,
    Button,
    DropdownMenu,
    Empty,
    EmptyActions,
    EmptyTitle,
    SearchInput,
    Select,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="2" align="center" wrap>
        <div style="inline-size: 240px">
          <fs-search-input
            placeholder="Order or customer"
            [(value)]="word"
            [aria]="{ 'aria-label': 'Search orders' }"
          />
        </div>
        <fs-select
          aria-label="State"
          [items]="STATES"
          placeholder="Every state"
          clearable
          [(value)]="status"
        />
        <p fsText tone="muted" size="sm" role="status" style="margin-inline-end: auto">
          {{ found().length }} of {{ ORDERS.length }}
        </p>
        <button fsButton [fsTrigger]="menu">Export</button>
        <fs-dropdown-menu
          #menu
          align="end"
          [items]="FORMATS"
          (select)="toast('' + found().length + ' orders go to ' + $event.value)"
        />
      </div>
      @if (found().length) {
        <div fsTableScroll label="Orders">
          <table fsTable style="white-space: nowrap">
            <thead fsTableHeader>
              <tr fsTableRow>
                <th fsTableHead>Order</th>
                <th fsTableHead>Customer</th>
                <th fsTableHead>Day</th>
                <th fsTableHead>State</th>
                <th fsTableHead align="end">Sum</th>
              </tr>
            </thead>
            <tbody fsTableBody>
              @for (one of found().slice(0, 7); track one.id) {
                <tr fsTableRow>
                  <td fsTableCell>{{ one.id }}</td>
                  <td fsTableCell>{{ one.customer }}</td>
                  <td fsTableCell>{{ dayText(one.day) }}</td>
                  <td fsTableCell>
                    <span fsBadge size="sm" [tone]="TONE[one.state]">
                      {{ one.state }}
                    </span>
                  </td>
                  <td fsTableCell align="end">{{ euros(one.sum) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <div fsEmpty>
          <div fsEmptyTitle>No order matches</div>
          <div fsEmptyActions>
            <button fsButton (press)="clear()">Clear the filters</button>
          </div>
        </div>
      }
    </div>
  `,
})
export class TableToolbar {
  protected readonly STATES = STATES;
  protected readonly ORDERS = ORDERS;
  protected readonly FORMATS = FORMATS;
  protected readonly toast = toast;
  protected readonly dayText = dayText;
  protected readonly TONE = TONE;
  protected readonly euros = euros;
  protected readonly word = signal('');
  protected readonly status = signal<string | null>(null);
  protected readonly found = computed(() =>
    ORDERS.filter(
      (one) =>
        (!this.status() || one.state === this.status()!) &&
        `${one.id} ${one.customer}`
          .toLowerCase()
          .includes(this.word().trim().toLowerCase())
    )
  );
  protected readonly clear = () => {
    this.word.set('');
    this.status.set(null);
  };
}
