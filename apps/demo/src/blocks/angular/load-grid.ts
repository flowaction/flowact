import { Component, signal } from '@angular/core';
import {
  Badge,
  Button,
  Popover,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  Trigger,
} from '@flowact/ui-angular';

const WEEKS = ['Jan 18', 'Jan 25', 'Feb 1', 'Feb 8', 'Feb 15'];
interface Work {
  readonly what: string;
  readonly hours: number;
}
const PEOPLE: readonly {
  readonly name: string;
  readonly weeks: readonly (readonly Work[])[];
}[] = [
  {
    name: 'Hana Seo',
    weeks: [
      [
        { what: 'Site walk', hours: 8 },
        { what: 'Permits', hours: 12 },
      ],
      [{ what: 'Permits', hours: 16 }],
      [{ what: 'Final check', hours: 24 }],
      [],
      [{ what: 'Hand over', hours: 10 }],
    ],
  },
  {
    name: 'Ola Berg',
    weeks: [
      [{ what: 'Old frames', hours: 40 }],
      [
        { what: 'New frames', hours: 32 },
        { what: 'Repair at Pier 3', hours: 16 },
      ],
      [{ what: 'Doors', hours: 30 }],
      [{ what: 'Doors', hours: 20 }],
      [],
    ],
  },
  {
    name: 'Kenji Arai',
    weeks: [
      [{ what: 'Order the glass', hours: 12 }],
      [
        { what: 'Install the glass', hours: 40 },
        { what: 'Repair at Pier 3', hours: 12 },
      ],
      [{ what: 'Install the glass', hours: 36 }],
      [{ what: 'West side', hours: 28 }],
      [{ what: 'West side', hours: 40 }],
    ],
  },
  {
    name: 'Ruth Okafor',
    weeks: [
      [],
      [{ what: 'Heating', hours: 32 }],
      [{ what: 'Heating', hours: 18 }],
      [{ what: 'Pump', hours: 24 }],
      [],
    ],
  },
];
const FULL = 40;
const sum = (work: readonly Work[]) => work.reduce((all, one) => all + one.hours, 0);

/** Hours of each person in each week. A cell that is too full opens to what fills it. */
@Component({
  selector: 'app-load-grid',
  imports: [
    Badge,
    Button,
    Popover,
    Stack,
    Switch,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <p fsText size="sm" tone="muted">
          Hours, of {{ FULL }} in a week. Press one to see the work.
        </p>
        <fs-switch label="Show what is free" [(checked)]="free" />
      </div>
      <div fsTableScroll label="Load by week">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>Person</th>
              @for (week of WEEKS; track week) {
                <th fsTableHead align="center">{{ week }}</th>
              }
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (row of PEOPLE; track row.name) {
              <tr fsTableRow>
                <td fsTableCell>{{ row.name }}</td>
                @for (work of row.weeks; track $index; let i = $index) {
                  @let hours = sum(work);
                  @let over = hours > FULL;
                  <td
                    fsTableCell
                    align="center"
                    [style.background]="backgroundOf(over, hours)"
                  >
                    <button
                      fsButton
                      size="sm"
                      variant="ghost"
                      [attr.aria-label]="
                        '' +
                        (free() ? FULL - hours : hours) +
                        ', ' +
                        row.name +
                        ', week of ' +
                        WEEKS[i]
                      "
                      [fsTrigger]="popover"
                    >
                      {{ free() ? FULL - hours : hours }}
                    </button>
                    <fs-popover #popover title="{{ row.name }}, week of {{ WEEKS[i] }}">
                      <div fsStack [gap]="2" style="inline-size: 240px">
                        @if (work.length) {
                          @for (one2 of work; track one2.what) {
                            <div fsStack direction="row" justify="between" [gap]="3">
                              <p fsText>{{ one2.what }}</p>
                              <p fsText tone="muted">{{ one2.hours }} hours</p>
                            </div>
                          }
                        } @else {
                          <p fsText tone="muted">Nothing yet.</p>
                        }
                        @if (over) {
                          <span fsBadge tone="danger">
                            {{ hours - FULL }} hours too many
                          </span>
                        }
                      </div>
                    </fs-popover>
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
export class LoadGrid {
  protected readonly FULL = FULL;
  protected readonly WEEKS = WEEKS;
  protected readonly PEOPLE = PEOPLE;
  protected readonly sum = sum;
  protected readonly free = signal(false);
  protected readonly backgroundOf = (over: boolean, hours: number) =>
    over
      ? 'color-mix(in oklab, var(--fs-danger) 18%, transparent)'
      : `color-mix(in oklab, var(--fs-primary) ${Math.round(hours * 0.7)}%, transparent)`;
}
