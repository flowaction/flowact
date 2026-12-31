import { Component, computed, signal } from '@angular/core';
import {
  Alert,
  AlertActions,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  NativeSelect,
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
} from '@flowact/ui-angular';
import { dayText, euros } from './orders.ts';

const BILLS = [
  { id: '2027-01', day: '2027-01-01', sum: 72, state: 'Open' },
  { id: '2026-12', day: '2026-12-01', sum: 72, state: 'Paid' },
  { id: '2026-11', day: '2026-11-01', sum: 72, state: 'Paid' },
  { id: '2026-10', day: '2026-10-01', sum: 54, state: 'Paid back' },
  { id: '2026-09', day: '2026-09-01', sum: 54, state: 'Paid' },
];
const TONE = { Open: 'warning', Paid: 'success', 'Paid back': 'info' } as Readonly<
  Record<string, 'warning' | 'success' | 'info'>
>;
const YEARS = [
  { value: 'all', label: 'All years' },
  { value: '2027', label: '2027' },
  { value: '2026', label: '2026' },
];

/** Every bill so far: by year, what is open, and all of them in one file. */
@Component({
  selector: 'app-billing-history',
  imports: [
    Alert,
    AlertActions,
    AlertDescription,
    AlertTitle,
    Badge,
    Button,
    NativeSelect,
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
    <div fsStack [gap]="3" style="max-inline-size: 720px; margin-inline: auto">
      @if (open().length > 0) {
        <div fsAlert tone="warning">
          <div fsAlertTitle>{{ euros(open()[0]!.sum) }} are open</div>
          <div fsAlertDescription>The bill of January 1 is due on the 31st.</div>
          <div fsAlertActions>
            <button fsButton size="sm" (press)="payItNow()">Pay it now</button>
          </div>
        </div>
      }
      <div fsStack direction="row" [gap]="2" align="center" wrap>
        <div style="inline-size: 130px">
          <fs-native-select
            size="sm"
            [items]="YEARS"
            [(value)]="year"
            [aria]="{ 'aria-label': 'Year' }"
          />
        </div>
        <p fsText role="status" size="sm" tone="muted" style="margin-inline-end: auto">
          {{ shown().length }} bills,
          {{
            euros(
              shown().reduce(
                (sum, one) => sum + (one.state === 'Paid back' ? 0 : one.sum),
                0
              )
            )
          }}
        </p>
        <button
          fsButton
          size="sm"
          (press)="toast.success('' + shown().length + ' bills in one file')"
        >
          Download all
        </button>
      </div>
      <div fsTableScroll label="Bills">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>Bill</th>
              <th fsTableHead>Day</th>
              <th fsTableHead>State</th>
              <th fsTableHead align="end">Sum</th>
              <th fsTableHead align="end">File</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (row of shown(); track row.id) {
              <tr fsTableRow>
                <td fsTableCell>{{ row.id }}</td>
                <td fsTableCell>{{ dayText(row.day) }}, {{ row.day.slice(0, 4) }}</td>
                <td fsTableCell>
                  <span fsBadge size="sm" [tone]="TONE[row.state]!">
                    {{ row.state }}
                  </span>
                </td>
                <td fsTableCell align="end">{{ euros(row.sum) }}</td>
                <td fsTableCell align="end">
                  <button
                    fsButton
                    size="sm"
                    variant="ghost"
                    [attr.aria-label]="'PDF of ' + row.id"
                    (press)="toast('' + row.id + '.pdf')"
                  >
                    PDF
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class BillingHistory {
  protected readonly euros = euros;
  protected readonly YEARS = YEARS;
  protected readonly toast = toast;
  protected readonly dayText = dayText;
  protected readonly TONE = TONE;
  protected readonly bills = signal(BILLS);
  protected readonly year = signal('all');
  protected readonly shown = computed(() =>
    this.bills().filter(
      ({ day }) => this.year() === 'all' || day.startsWith(this.year())
    )
  );
  protected readonly open = computed(() =>
    this.bills().filter(({ state }) => state === 'Open')
  );
  protected readonly payItNow = () => {
    this.bills.set(
      this.bills().map((one) =>
        one.state === 'Open' ? { ...one, state: 'Paid' } : one
      )
    );
  };
}
