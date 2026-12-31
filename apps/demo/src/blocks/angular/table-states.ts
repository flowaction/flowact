import { Component, effect, signal } from '@angular/core';
import {
  Alert,
  AlertActions,
  AlertDescription,
  AlertTitle,
  Button,
  Empty,
  EmptyDescription,
  EmptyTitle,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  ToggleGroup,
} from '@flowact/ui-angular';
import { dayText, euros, ORDERS } from './orders.ts';

const STATES = ['Loading', 'Failed', 'Empty', 'Rows'].map((value) => ({
  value,
  label: value,
}));

/** One table in its four states: loading, failed, empty, and full. */
@Component({
  selector: 'app-table-states',
  imports: [
    Alert,
    AlertActions,
    AlertDescription,
    AlertTitle,
    Button,
    Empty,
    EmptyDescription,
    EmptyTitle,
    Skeleton,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    ToggleGroup,
  ],
  template: `
    <div fsStack [gap]="3">
      <fs-toggle-group
        label="State"
        size="sm"
        [items]="STATES"
        [value]="[status()]"
        (valueChange)="state($event)"
        variant="segmented"
        [emptiable]="false"
        style="align-self: start"
      />
      <div fsTableScroll label="Orders">
        <table
          fsTable
          [attr.aria-busy]="status() === 'Loading'"
          style="white-space: nowrap; table-layout: fixed"
          [style.min-inline-size.px]="status() === 'Rows' ? 420 : 0"
        >
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>Order</th>
              <th fsTableHead>Customer</th>
              <th fsTableHead>Day</th>
              <th fsTableHead align="end">Sum</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @if (status() === 'Rows') {
              @for (one of ORDERS.slice(0, 5); track one.id) {
                <tr fsTableRow>
                  <td fsTableCell>{{ one.id }}</td>
                  <td fsTableCell>{{ one.customer }}</td>
                  <td fsTableCell>{{ dayText(one.day) }}</td>
                  <td fsTableCell align="end">{{ euros(one.sum) }}</td>
                </tr>
              }
            }
            @if (status() === 'Loading') {
              @for (width of [70, 90, 60, 80, 65]; track width) {
                <tr fsTableRow>
                  @for (n of [1, 2, 3, 4]; track n) {
                    <td fsTableCell>
                      <div fsSkeleton [style.inline-size]="'' + width + '%'"></div>
                    </td>
                  }
                </tr>
              }
            }
            @if (status() === 'Empty') {
              <tr fsTableRow>
                <td fsTableCell colspan="4">
                  <div fsEmpty style="margin-inline: auto">
                    <div fsEmptyTitle>No orders yet</div>
                    <div fsEmptyDescription>The first one shows up here by itself.</div>
                  </div>
                </td>
              </tr>
            }
            @if (status() === 'Failed') {
              <tr fsTableRow>
                <td fsTableCell colspan="4" style="white-space: normal">
                  <div fsAlert tone="danger" live="assertive">
                    <div fsAlertTitle>The orders did not load</div>
                    <div fsAlertDescription>
                      The server did not answer in ten seconds.
                    </div>
                    <div fsAlertActions>
                      <button fsButton size="sm" (press)="status.set('Loading')">
                        Try again
                      </button>
                    </div>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class TableStates {
  protected readonly STATES = STATES;
  protected readonly ORDERS = ORDERS;
  protected readonly dayText = dayText;
  protected readonly euros = euros;
  protected readonly status = signal('Failed');
  protected readonly state = ([next]: string[]) => {
    if (next) this.status.set(next);
  };

  constructor() {
    // Stands in for your request: it takes a second, then the rows are there.
    effect((onCleanup) => {
      if (this.status() !== 'Loading') return;
      const timer = setTimeout(() => {
        this.status.set('Rows');
      }, 2500);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
