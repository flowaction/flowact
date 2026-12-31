import { Component, signal } from '@angular/core';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Column,
  Columns,
  Heading,
  Separator,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  toast,
} from '@flowact/ui-angular';

const LINES = [
  { what: 'Glass, 120 x 80', count: 24, price: 310 },
  { what: 'Setting it in, days', count: 6, price: 420 },
  { what: 'Crane, hours', count: 5, price: 95 },
];
const TAX = 0.23;
const money = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });

/** An invoice as the customer gets it, with its state, its sums, and what you can do with it. */
@Component({
  selector: 'app-invoice-sheet',
  imports: [
    Badge,
    Button,
    Card,
    CardContent,
    Column,
    Columns,
    Heading,
    Separator,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
  ],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 720px; margin-inline: auto">
      <div fsStack direction="row" [gap]="2" align="center" justify="end" wrap>
        <span
          fsBadge
          [tone]="paid() ? 'success' : 'warning'"
          role="status"
          style="margin-inline-end: auto"
        >
          {{ paid() ? 'Paid on January 19' : 'Due on February 2' }}
        </span>
        <button fsButton (press)="print()">Print</button>
        <button
          fsButton
          (press)="toast.success('A reminder is on its way')"
          [disabled]="paid()"
        >
          Remind
        </button>
        <button fsButton variant="primary" (press)="paid.set(!paid())">
          {{ paid() ? 'Not paid after all' : 'It is paid' }}
        </button>
      </div>
      <div fsCard>
        <div fsCardContent>
          <div fsStack [gap]="5">
            <div fsColumns [columns]="{ base: 1, sm: 2 }" [gap]="4">
              <div fsColumn>
                <div fsStack [gap]="1">
                  <h3 fsHeading [size]="2">Invoice 2027-014</h3>
                  <p fsText tone="muted">January 19, 2027</p>
                </div>
              </div>
              <div fsColumn>
                <div fsStack [gap]="0">
                  <p fsText weight="medium">Clara Mendes</p>
                  <p fsText tone="muted">Rua das Flores 12</p>
                  <p fsText tone="muted">Lisbon</p>
                </div>
              </div>
            </div>
            <div fsSeparator></div>
            <div fsTableScroll label="Lines of the invoice">
              <table fsTable style="white-space: nowrap">
                <thead fsTableHeader>
                  <tr fsTableRow>
                    <th fsTableHead>What</th>
                    <th fsTableHead align="end">Count</th>
                    <th fsTableHead align="end">Price</th>
                    <th fsTableHead align="end">Sum</th>
                  </tr>
                </thead>
                <tbody fsTableBody>
                  @for (row of LINES; track row.what) {
                    <tr fsTableRow>
                      <td fsTableCell>{{ row.what }}</td>
                      <td fsTableCell align="end">{{ row.count }}</td>
                      <td fsTableCell align="end">{{ money.format(row.price) }}</td>
                      <td fsTableCell align="end">
                        {{ money.format(row.count * row.price) }}
                      </td>
                    </tr>
                  }
                </tbody>
                <tfoot fsTableFooter>
                  <tr fsTableRow>
                    <td fsTableCell colspan="3">Before tax</td>
                    <td fsTableCell align="end">{{ money.format(sum) }}</td>
                  </tr>
                  <tr fsTableRow>
                    <td fsTableCell colspan="3">Tax, 23%</td>
                    <td fsTableCell align="end">{{ money.format(sum * TAX) }}</td>
                  </tr>
                  <tr fsTableRow>
                    <td fsTableCell colspan="3"><strong>To pay</strong></td>
                    <td fsTableCell align="end">
                      <strong>{{ money.format(sum * (1 + TAX)) }}</strong>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class InvoiceSheet {
  protected readonly toast = toast;
  protected readonly LINES = LINES;
  protected readonly money = money;
  protected readonly TAX = TAX;
  protected readonly paid = signal(false);
  protected readonly sum = LINES.reduce((all, one) => all + one.count * one.price, 0);
  protected readonly print = () => print();
}
