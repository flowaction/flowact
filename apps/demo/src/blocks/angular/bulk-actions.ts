import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Checkbox,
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
  Toolbar,
  ToolbarButton,
  ToolbarSeparator,
} from '@flowact/ui-angular';
import { euros, type Order, ORDERS, TONE } from './orders.ts';

/** Pick rows, and a bar says how many and what can be done with them. */
@Component({
  selector: 'app-bulk-actions',
  imports: [
    Badge,
    Button,
    Checkbox,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    Toolbar,
    ToolbarButton,
    ToolbarSeparator,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsTableScroll label="Orders">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>
                <fs-checkbox
                  [checked]="all()"
                  [indeterminate]="!all() && picked().length > 0"
                  (checkedChange)="pickEveryOrder()"
                  [aria]="{ 'aria-label': 'Pick every order' }"
                />
              </th>
              <th fsTableHead>Order</th>
              <th fsTableHead>Customer</th>
              <th fsTableHead>State</th>
              <th fsTableHead align="end">Sum</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (one of orders(); track one.id) {
              @let on = picked().includes(one.id);
              <tr fsTableRow [selected]="on">
                <td fsTableCell>
                  <fs-checkbox
                    [checked]="on"
                    (checkedChange)="pick(on, one)"
                    [aria]="{ 'aria-label': 'Pick ' + one.id }"
                  />
                </td>
                <td fsTableCell>{{ one.id }}</td>
                <td fsTableCell>{{ one.customer }}</td>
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
      <div fsStack direction="row" justify="center" style="min-block-size: 50px">
        @if (picked().length) {
          <div fsToolbar label="Picked orders" style="inline-size: fit-content">
            <p
              fsText
              size="sm"
              weight="medium"
              role="status"
              style="padding-inline: 8px"
            >
              {{ picked().length }} picked
            </p>
            <div fsToolbarSeparator></div>
            <button fsToolbarButton (press)="markAsSent()">Mark as sent</button>
            <button
              fsToolbarButton
              tone="danger"
              (press)="
                change(
                  orders().filter((one) => !picked().includes(one.id)),
                  '' + picked().length + ' deleted'
                )
              "
            >
              Delete
            </button>
            <button fsToolbarButton (press)="picked.set([])">Clear</button>
          </div>
        } @else if (orders().length) {
          <p fsText tone="muted" size="sm">Pick a row to work with it.</p>
        } @else {
          <button fsButton (press)="orders.set(ORDERS.slice(0, 6))">
            Bring the orders back
          </button>
        }
      </div>
    </div>
  `,
})
export class BulkActions {
  protected readonly TONE = TONE;
  protected readonly euros = euros;
  protected readonly ORDERS = ORDERS;
  protected readonly orders = signal<readonly Order[]>(ORDERS.slice(0, 6));
  protected readonly picked = signal<readonly string[]>(['A-2042', 'A-2044']);
  protected readonly all = computed(
    () => this.orders().length > 0 && this.picked().length === this.orders().length
  );
  protected readonly change = (next: readonly Order[], said: string) => {
    const ordersBefore = this.orders();
    this.orders.set(next);
    this.picked.set([]);
    toast(said, {
      action: {
        label: 'Undo',
        onPress: () => {
          this.orders.set(ordersBefore);
        },
      },
    });
  };
  protected readonly pickEveryOrder = () => {
    this.picked.set(this.all() ? [] : this.orders().map(({ id }) => id));
  };
  protected readonly pick = (on: boolean, one: Order) => {
    this.picked.set(
      on ? this.picked().filter((id) => id !== one.id) : [...this.picked(), one.id]
    );
  };
  protected readonly markAsSent = () =>
    this.change(
      this.orders().map((one) =>
        this.picked().includes(one.id) ? { ...one, state: 'Sent' } : one
      ),
      `${this.picked().length} marked as sent`
    );
}
