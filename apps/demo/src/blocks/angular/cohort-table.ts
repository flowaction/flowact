import { Component, signal } from '@angular/core';
import {
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  ToggleGroup,
} from '@flowact/ui-angular';

const GROUPS = [
  { month: 'August', new: 120, left: [81, 70, 64, 61, 59] },
  { month: 'September', new: 146, left: [84, 72, 67, 63] },
  { month: 'October', new: 98, left: [77, 61, 55] },
  { month: 'November', new: 164, left: [88, 79] },
  { month: 'December', new: 152, left: [90] },
];
const AS = [
  { value: 'share', label: 'Percent' },
  { value: 'people', label: 'People' },
];
const MONTHS = [1, 2, 3, 4, 5];

/** Of the customers who came in a month, how many are still here later. The darker the cell, the more stayed. */
@Component({
  selector: 'app-cohort-table',
  imports: [
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    ToggleGroup,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <p fsText tone="muted" size="sm">
          After one month, {{ text }}% of the customers are still here. After five,
          {{ shown }}%.
        </p>
        <fs-toggle-group
          label="Show as"
          size="sm"
          [items]="AS"
          [value]="[unit()]"
          (valueChange)="showAs($event)"
          variant="segmented"
          [emptiable]="false"
        />
      </div>
      <div fsTableScroll label="Customers who stay">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>Came in</th>
              <th fsTableHead align="end">New</th>
              @for (n of MONTHS; track n) {
                <th fsTableHead align="center">
                  {{ n === 1 ? '1 month' : '' + n + ' months' }}
                </th>
              }
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (one of GROUPS; track one.month) {
              <tr fsTableRow>
                <td fsTableCell>{{ one.month }}</td>
                <td fsTableCell align="end">{{ one.new }}</td>
                @for (n of MONTHS; track n; let i = $index) {
                  @let share = one.left[i];
                  <td
                    fsTableCell
                    align="center"
                    [style.background]="
                      share === undefined ? null : backgroundOf(share!)
                    "
                  >
                    {{ shown2(share!, one) }}
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class CohortTable {
  protected readonly AS = AS;
  protected readonly MONTHS = MONTHS;
  protected readonly GROUPS = GROUPS;
  protected readonly unit = signal('share');
  protected readonly mean = (i: number) => {
    const known = GROUPS.filter(({ left }) => left[i] !== undefined);
    const people = known.reduce((sum, one) => sum + one.new, 0);
    return known.reduce((sum, one) => sum + one.left[i]! * one.new, 0) / people;
  };
  protected readonly text = Math.round(this.mean(0));
  protected readonly shown = Math.round(this.mean(4));
  protected readonly showAs = ([next]: string[]) => {
    if (next) this.unit.set(next);
  };
  protected readonly shown2 = (
    share: number,
    one: { month: string; new: number; left: number[] }
  ) =>
    share === undefined
      ? ''
      : this.unit() === 'share'
        ? `${share}%`
        : Math.round((share / 100) * one.new);
  protected readonly backgroundOf = (share: number) =>
    `color-mix(in oklab, var(--fs-primary) ${Math.round((share - 45) * 0.9)}%, transparent)`;
}
