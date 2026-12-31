import { Component, signal } from '@angular/core';
import { dayText, euros, ORDERS, TONE, type Order } from './orders.ts';
import {
  Badge,
  Button,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  toast,
  VisuallyHidden,
} from '@flowact/ui-angular';

const THINGS = ['Desk lamp', 'Step stool', 'Hall bench'];

/** A row that opens to what is behind it, without leaving the table. */
@Component({
  selector: 'app-row-detail',
  imports: [
    Badge,
    Button,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    VisuallyHidden,
  ],
  template: `
    <div fsTableScroll label="Orders">
      <table fsTable style="white-space: nowrap">
        <thead fsTableHeader>
          <tr fsTableRow>
            <th fsTableHead><span fsVisuallyHidden>Details</span></th>
            <th fsTableHead>Order</th>
            <th fsTableHead>Customer</th>
            <th fsTableHead>State</th>
            <th fsTableHead align="end">Sum</th>
          </tr>
        </thead>
        <tbody fsTableBody>
          @for (one of ORDERS.slice(0, 5); track one.id; let i = $index) {
            @let on = open().includes(one.id);
            <tr fsTableRow>
              <td fsTableCell>
                <button
                  fsButton
                  size="sm"
                  variant="ghost"
                  label="Details of {{ one.id }}"
                  [attr.aria-expanded]="on"
                  (press)="detailsOf(on, one)"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    [style.rotate]="on ? '90deg' : '0deg'"
                  >
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </td>
              <td fsTableCell>{{ one.id }}</td>
              <td fsTableCell>{{ one.customer }}</td>
              <td fsTableCell>
                <span fsBadge size="sm" [tone]="TONE[one.state]">{{ one.state }}</span>
              </td>
              <td fsTableCell align="end">{{ euros(one.sum) }}</td>
            </tr>
            @if (on) {
              <tr fsTableRow>
                <td fsTableCell></td>
                <td fsTableCell colspan="4">
                  <div
                    fsStack
                    direction="row"
                    [gap]="6"
                    justify="between"
                    wrap
                    style="padding-block: 8px"
                  >
                    <dl fsDataList size="sm">
                      @for (
                        each of [
                          ['Ordered', dayText(one.day)],
                          ['Region', one.region],
                          ['What', '' + (1 + (i % 3)) + ' ' + THINGS[i % 3]],
                        ];
                        track each[0]
                      ) {
                        <div fsDataListItem>
                          <dt fsDataListLabel>{{ each[0] }}</dt>
                          <dd fsDataListValue>{{ each[1] }}</dd>
                        </div>
                      }
                    </dl>
                    <div fsStack direction="row" [gap]="2" align="end">
                      <button fsButton size="sm" (press)="toast('A note on ' + one.id)">
                        Add a note
                      </button>
                      <button
                        fsButton
                        size="sm"
                        (press)="toast('' + one.id + ' opens')"
                      >
                        Open the order
                      </button>
                    </div>
                  </div>
                </td>
              </tr>
            }
          }
        </tbody>
      </table>
    </div>
  `,
})
export class RowDetail {
  protected readonly ORDERS = ORDERS;
  protected readonly TONE = TONE;
  protected readonly euros = euros;
  protected readonly dayText = dayText;
  protected readonly THINGS = THINGS;
  protected readonly toast = toast;
  protected readonly open = signal<readonly string[]>(['A-2042']);
  protected readonly detailsOf = (on: boolean, one: Order) => {
    this.open.set(
      on ? this.open().filter((id) => id !== one.id) : [...this.open(), one.id]
    );
  };
}
