import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  NumberInput,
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

const DAYS = ['Mon 18', 'Tue 19', 'Wed 20', 'Thu 21', 'Fri 22'];
const FIRST: Readonly<Record<string, readonly (number | null)[]>> = {
  'Install the glass': [4, 6, 8, null, null],
  'Repair at Pier 3': [3, 2, null, null, null],
  Meetings: [1, null, 1, null, null],
};
const sum = (hours: readonly (number | null)[]) =>
  hours.reduce<number>((all, one) => all + (one ?? 0), 0);

/** The hours of a week for each task, with the sum of each day and each row. */
@Component({
  selector: 'app-time-entry',
  imports: [
    Badge,
    Button,
    NumberInput,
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
    <div fsStack [gap]="3">
      <div fsTableScroll label="Hours of the week">
        <table fsTable size="sm" style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>Task</th>
              @for (name of DAYS; track name) {
                <th fsTableHead>{{ name }}</th>
              }
              <th fsTableHead align="end">Sum</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (name of names(); track name) {
              <tr fsTableRow>
                <td fsTableCell>{{ name }}</td>
                @for (on of DAYS; track on; let i = $index) {
                  <td fsTableCell>
                    <div style="inline-size: 78px">
                      <fs-number-input
                        size="sm"
                        [min]="0"
                        [max]="24"
                        [step]="0.5"
                        [value]="week()[name]![i] ?? null"
                        (valueChange)="onChange(name, i, $event)"
                        [aria]="{ 'aria-label': '' + name + ', ' + on }"
                      />
                    </div>
                  </td>
                }
                <td fsTableCell align="end">{{ sum(week()[name]!) }}</td>
              </tr>
            }
          </tbody>
          <tfoot fsTableFooter>
            <tr fsTableRow>
              <td fsTableCell>All</td>
              @for (on of DAYS; track on; let i = $index) {
                <td fsTableCell>
                  {{ day(i) }}
                  @if (day(i) > 8) {
                    &ngsp;
                    <span fsBadge size="sm" tone="warning">Over 8</span>
                  }
                </td>
              }
              <td fsTableCell align="end">{{ total() }}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <p fsText tone="muted" size="sm" role="status">
          {{
            total() >= 40
              ? 'The week is full.'
              : '' + (40 - total()) + ' of 40 hours are missing.'
          }}
        </p>
        <div fsStack direction="row" [gap]="2">
          <button fsButton (press)="copyTheDay()">Copy the day before</button>
          <button
            fsButton
            variant="primary"
            (press)="toast.success('' + total() + ' hours sent')"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  `,
})
export class TimeEntry {
  protected readonly DAYS = DAYS;
  protected readonly sum = sum;
  protected readonly toast = toast;
  protected readonly week = signal(FIRST);
  protected readonly names = computed(() => Object.keys(this.week()));
  protected readonly day = (i: number) =>
    sum(this.names().map((name) => this.week()[name]![i]!));
  protected readonly total = computed(() => sum(DAYS.map((_, i) => this.day(i))));
  protected readonly onChange = (name: string, i: number, hours: number | null) => {
    this.week.set({
      ...this.week(),
      [name]: this.week()[name]!.map((was, at) => (at === i ? hours : was)),
    });
  };
  protected readonly copyTheDay = () => {
    this.week.set(
      Object.fromEntries(
        this.names().map((name) => [
          name,
          DAYS.map(
            (_, i) => this.week()[name]![i] ?? (i ? this.week()[name]![i - 1]! : null)
          ),
        ])
      )
    );
  };
}
