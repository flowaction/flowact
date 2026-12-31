import { Component, computed, signal } from '@angular/core';
import {
  Button,
  NativeSelect,
  Pagination,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
} from '@flowact/ui-angular';
import { dayText, euros, ORDERS } from './orders.ts';

const SIZES = ['5', '8', '12'].map((value) => ({ value, label: `${value} rows` }));
const HEADS = [
  { id: 'id', label: 'Order' },
  { id: 'customer', label: 'Customer' },
  { id: 'day', label: 'Day' },
  { id: 'sum', label: 'Sum' },
] as const;

/** A page of rows at a time, as many as you like, in the order you choose. */
@Component({
  selector: 'app-pager-table',
  imports: [
    Button,
    NativeSelect,
    Pagination,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsTableScroll label="Orders">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              @for (row of HEADS; track row.id) {
                <th
                  fsTableHead
                  [align]="row.id === 'sum' ? 'end' : 'start'"
                  [sort]="
                    sort().by === row.id
                      ? sort().down
                        ? 'descending'
                        : 'ascending'
                      : 'none'
                  "
                >
                  <button
                    fsButton
                    size="sm"
                    variant="ghost"
                    (press)="
                      sort.set({
                        by: row.id,
                        down: sort().by === row.id && !sort().down,
                      });
                      page.set(1)
                    "
                  >
                    {{ row.label }}
                  </button>
                </th>
              }
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (one of shown(); track one.id) {
              <tr fsTableRow>
                <td fsTableCell>{{ one.id }}</td>
                <td fsTableCell>{{ one.customer }}</td>
                <td fsTableCell>{{ dayText(one.day) }}</td>
                <td fsTableCell align="end">{{ euros(one.sum) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <div fsStack direction="row" [gap]="2" align="center">
          <div style="inline-size: 110px">
            <fs-native-select
              size="sm"
              [items]="SIZES"
              [value]="size()"
              (valueChange)="rowsOnA($event)"
              [aria]="{ 'aria-label': 'Rows on a page' }"
            />
          </div>
          <p fsText size="sm" tone="muted" role="status">
            {{ from() + 1 }} to {{ text() }} of {{ rows().length }}
          </p>
        </div>
        <fs-pagination
          [(page)]="page"
          [total]="rows().length"
          [pageSize]="pageSizeOf()"
          size="sm"
        />
      </div>
    </div>
  `,
})
export class PagerTable {
  protected readonly HEADS = HEADS;
  protected readonly dayText = dayText;
  protected readonly euros = euros;
  protected readonly SIZES = SIZES;
  protected readonly page = signal(1);
  protected readonly size = signal('5');
  protected readonly sort = signal<{ by: (typeof HEADS)[number]['id']; down: boolean }>(
    { by: 'id', down: false }
  );
  protected readonly rows = computed(() =>
    [...ORDERS].sort(
      (a, b) =>
        (a[this.sort().by] < b[this.sort().by] ? -1 : 1) * (this.sort().down ? -1 : 1)
    )
  );
  protected readonly from = computed(() => (this.page() - 1) * Number(this.size()));
  protected readonly shown = computed(() =>
    this.rows().slice(this.from(), this.from() + Number(this.size()))
  );
  protected readonly rowsOnA = (next: string) => {
    const fromBefore = this.from();
    this.size.set(next);
    this.page.set(Math.floor(fromBefore / Number(next)) + 1);
  };
  protected readonly text = computed(() =>
    Math.min(this.from() + Number(this.size()), this.rows().length)
  );
  protected readonly pageSizeOf = computed(() => Number(this.size()));
}
