import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Progress,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  toast,
} from '@flowact/ui-angular';

const FIRST = [
  { name: 'Glass, 120 x 80', have: 4, low: 6, full: 24, week: 3 },
  { name: 'Oak frame', have: 31, low: 10, full: 40, week: 5 },
  { name: 'Seal, 10 m', have: 9, low: 8, full: 30, week: 4 },
  { name: 'Hinge', have: 0, low: 20, full: 120, week: 18 },
  { name: 'Valve', have: 14, low: 4, full: 16, week: 1 },
];
type Part = (typeof FIRST)[number];
const stateOf = ({ have, low }: Part) =>
  have === 0
    ? (['Gone', 'danger'] as const)
    : have <= low
      ? (['Low', 'warning'] as const)
      : (['Enough', 'success'] as const);

/** What is on the shelf, what runs out first, and an order for all that is low. */
@Component({
  selector: 'app-stock-table',
  imports: [
    Badge,
    Button,
    Progress,
    Stack,
    Switch,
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
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <fs-switch label="Only what is low" [(checked)]="only" />
        <div fsStack direction="row" [gap]="2">
          @if (ordered().length > 0) {
            <button fsButton (press)="arrive()">It has arrived</button>
          }
          <button
            fsButton
            variant="primary"
            [disabled]="!open().length"
            (press)="orderWhatIs()"
          >
            Order what is low
          </button>
        </div>
      </div>
      <div fsTableScroll label="Stock">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>Part</th>
              <th fsTableHead>State</th>
              <th fsTableHead>On the shelf</th>
              <th fsTableHead align="end">Lasts</th>
              <th fsTableHead align="end">To order</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (one of rows(); track one.name) {
              @let each = stateOf(one);
              <tr fsTableRow>
                <td fsTableCell>{{ one.name }}</td>
                <td fsTableCell>
                  <span
                    fsBadge
                    size="sm"
                    [tone]="ordered().includes(one.name) ? 'info' : each[1]"
                  >
                    {{ ordered().includes(one.name) ? 'Ordered' : each[0] }}
                  </span>
                </td>
                <td fsTableCell>
                  <div fsStack direction="row" [gap]="2" align="center">
                    <div style="inline-size: 110px">
                      <fs-progress
                        label="{{ one.name }} on the shelf"
                        hideLabel
                        size="sm"
                        [tone]="each[1]"
                        [value]="one.have"
                        [max]="one.full"
                      />
                    </div>
                    {{ one.have }} of {{ one.full }}
                  </div>
                </td>
                <td fsTableCell align="end">{{ text(one) }}</td>
                <td fsTableCell align="end">
                  {{ one.have <= one.low ? one.full - one.have : '' }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class StockTable {
  protected readonly stateOf = stateOf;
  protected readonly parts = signal<readonly Part[]>(FIRST);
  protected readonly ordered = signal<readonly string[]>([]);
  protected readonly only = signal(false);
  protected readonly low = computed(() =>
    this.parts().filter((one) => one.have <= one.low)
  );
  protected readonly open = computed(() =>
    this.low().filter(({ name }) => !this.ordered().includes(name))
  );
  protected readonly arrive = () => {
    this.parts.set(
      this.parts().map((one) =>
        this.ordered().includes(one.name) ? { ...one, have: one.full } : one
      )
    );
    this.ordered.set([]);
  };
  protected readonly orderWhatIs = () => {
    const openBefore = this.open();
    this.ordered.set([...this.ordered(), ...openBefore.map(({ name }) => name)]);
    toast.success(`${openBefore.length} parts ordered`);
  };
  protected readonly rows = computed(() =>
    [...(this.only() ? this.low() : this.parts())].sort(
      (a, b) => a.have / a.week - b.have / b.week
    )
  );
  protected readonly text = (one: {
    name: string;
    have: number;
    low: number;
    full: number;
    week: number;
  }) =>
    one.have
      ? `${Math.round(one.have / one.week)} ${Math.round(one.have / one.week) === 1 ? 'week' : 'weeks'}`
      : 'None left';
}
