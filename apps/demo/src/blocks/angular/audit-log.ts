import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Button,
  DatePicker,
  type DateRange,
  Empty,
  EmptyActions,
  EmptyTitle,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
} from '@flowact/ui-angular';

const LOG = [
  {
    at: '2027-01-19T16:20',
    who: 'Hana Seo',
    what: 'Role of Ola Berg',
    from: 'Member',
    to: 'Lead',
  },
  {
    at: '2027-01-19T11:04',
    who: 'Kenji Arai',
    what: 'Price of the glass',
    from: '12,900',
    to: '12,600',
  },
  {
    at: '2027-01-18T15:40',
    who: 'Hana Seo',
    what: 'Hand over',
    from: 'Jan 29',
    to: 'Feb 5',
  },
  {
    at: '2027-01-18T09:12',
    who: 'Ola Berg',
    what: 'Remove old frames',
    from: '40%',
    to: '60%',
  },
  {
    at: '2027-01-15T17:01',
    who: 'Kenji Arai',
    what: 'Order the glass',
    from: 'Open',
    to: 'Done',
  },
  {
    at: '2027-01-13T12:30',
    who: 'Hana Seo',
    what: 'Site survey',
    from: 'Open',
    to: 'Done',
  },
];
const PEOPLE = [...new Set(LOG.map(({ who }) => who))].map((value) => ({
  value,
  label: value,
}));
const time = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});

/** Who changed what and when, with the value before and after. Narrow it to a person or to some days. */
@Component({
  selector: 'app-audit-log',
  imports: [
    Avatar,
    Button,
    DatePicker,
    Empty,
    EmptyActions,
    EmptyTitle,
    Select,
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
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="2" wrap>
        <fs-select
          aria-label="Person"
          [items]="PEOPLE"
          placeholder="Everyone"
          clearable
          [(value)]="who"
        />
        <fs-date-picker
          range
          min="2027-01-01"
          max="2027-01-19"
          [(value)]="days"
          [aria]="{ 'aria-label': 'Days' }"
        />
      </div>
      @if (found().length) {
        <div fsTableScroll label="Changes">
          <table fsTable size="sm" style="white-space: nowrap">
            <thead fsTableHeader>
              <tr fsTableRow>
                <th fsTableHead>When</th>
                <th fsTableHead>Who</th>
                <th fsTableHead>What</th>
                <th fsTableHead>Before</th>
                <th fsTableHead>After</th>
              </tr>
            </thead>
            <tbody fsTableBody>
              @for (one of found(); track one.at) {
                <tr fsTableRow>
                  <td fsTableCell>
                    <time [attr.datetime]="one.at">{{ text(one) }}</time>
                  </td>
                  <td fsTableCell>
                    <div fsStack direction="row" [gap]="2" align="center">
                      <fs-avatar [name]="one.who" size="xs" decorative />
                      {{ one.who }}
                    </div>
                  </td>
                  <td fsTableCell>{{ one.what }}</td>
                  <td fsTableCell>
                    <del>{{ one.from }}</del>
                  </td>
                  <td fsTableCell>
                    <strong>{{ one.to }}</strong>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <div fsEmpty style="margin-inline: auto">
          <div fsEmptyTitle>Nobody changed anything then</div>
          <div fsEmptyActions>
            <button fsButton (press)="who.set(null); days.set(null)">
              Show every change
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class AuditLog {
  protected readonly PEOPLE = PEOPLE;
  protected readonly who = signal<string | null>(null);
  protected readonly days = signal<DateRange | null>(null);
  protected readonly found = computed(() =>
    LOG.filter(
      (one) =>
        (!this.who() || one.who === this.who()!) &&
        (!this.days()?.start || one.at.slice(0, 10) >= this.days()!.start!) &&
        (!this.days()?.end || one.at.slice(0, 10) <= this.days()!.end!)
    )
  );
  protected readonly text = (one: {
    at: string;
    who: string;
    what: string;
    from: string;
    to: string;
  }) => time.format(Date.parse(`${one.at}Z`));
}
