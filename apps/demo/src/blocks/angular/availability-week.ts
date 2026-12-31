import { Component, signal } from '@angular/core';
import {
  Button,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  VisuallyHidden,
} from '@flowact/ui-angular';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const HOURS = [8, 9, 10, 11, 13, 14, 15, 16];
const START = DAYS.flatMap((day) =>
  day === 'Wed'
    ? []
    : HOURS.filter((hour) => hour > 8 && hour < 15).map((hour) => `${day} ${hour}`)
);

/** The hours you can be booked. Press the cells, or a whole day. */
@Component({
  selector: 'app-availability-week',
  imports: [
    Button,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    VisuallyHidden,
  ],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 640px; margin-inline: auto">
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <p fsText role="status" weight="medium">{{ free().size }} hours a week</p>
        <div fsStack direction="row" [gap]="2">
          <button fsButton size="sm" variant="ghost" (press)="clear()">Clear</button>
          <button fsButton size="sm" (press)="usualHours()">Usual hours</button>
        </div>
      </div>
      <div fsTableScroll label="Hours you can be booked">
        <table fsTable size="sm">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead><span fsVisuallyHidden>Hour</span></th>
              @for (day of DAYS; track day) {
                @let keys = HOURS.map((hour) => '' + day + ' ' + hour);
                @let all = keys.every((key) => free().has(key));
                <th fsTableHead align="center">
                  <button
                    fsButton
                    size="sm"
                    variant="ghost"
                    [attr.aria-pressed]="all"
                    [attr.aria-label]="'' + day + ', the whole day'"
                    (press)="put(keys, !all)"
                  >
                    {{ day }}
                  </button>
                </th>
              }
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (hour of HOURS; track hour) {
              <tr fsTableRow>
                <th fsTableHead scope="row">{{ hour }}:00</th>
                @for (day of DAYS; track day) {
                  @let key = '' + day + ' ' + hour;
                  @let on = free().has(key);
                  <td fsTableCell style="padding: 2px">
                    <button
                      type="button"
                      [attr.aria-pressed]="on"
                      [attr.aria-label]="'' + day + ', ' + hour + ':00'"
                      (click)="put([key], !on)"
                      style="display: block; inline-size: 100%; min-inline-size: 48px; block-size: 28px; border: 1px solid var(--fs-border); border-radius: 4px; cursor: pointer"
                      [style.background]="on ? 'var(--fs-primary)' : 'transparent'"
                    ></button>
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
export class AvailabilityWeek {
  protected readonly DAYS = DAYS;
  protected readonly HOURS = HOURS;
  protected readonly free = signal<ReadonlySet<string>>(new Set(START));
  protected readonly put = (keys: readonly string[], on: boolean) => {
    this.free.set(
      new Set(
        on
          ? [...this.free(), ...keys]
          : [...this.free()].filter((key) => !keys.includes(key))
      )
    );
  };
  protected readonly clear = () => {
    this.free.set(new Set());
  };
  protected readonly usualHours = () => {
    this.free.set(new Set(START));
  };
}
