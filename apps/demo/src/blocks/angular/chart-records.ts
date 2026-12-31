import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Column,
  Columns,
  Heading,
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
import { Plot } from '@flowact/angular';
import { bar, plotTooltip } from '@flowact/chart';
import { euros, ORDERS, TONE } from './orders.ts';

const STATES = ['Open', 'Packed', 'Sent', 'Late'] as const;
interface Part {
  readonly state: string;
  readonly sum: number;
}
const PARTS: readonly Part[] = STATES.map((state) => ({
  state,
  sum: ORDERS.filter((one) => one.state === state).reduce(
    (all, one) => all + one.sum,
    0
  ),
}));
const series = [bar<Part>({ value: 'sum', label: 'Sum', radius: 4 })];
const X = [{ field: 'state' as const }];
const Y = [{ size: 60, format: (sum: unknown) => euros(Number(sum)) }];
const tooltip = plotTooltip();

/** Press a bar, or choose it from the list, and read the orders it is made of. */
@Component({
  selector: 'app-chart-records',
  imports: [
    Badge,
    Column,
    Columns,
    Heading,
    Plot,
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
    <div fsColumns [columns]="{ base: 1, md: 2 }" [gap]="5">
      <div fsColumn>
        <div fsStack [gap]="3">
          <fs-toggle-group
            label="State"
            size="sm"
            [items]="stateItems"
            [value]="[status()]"
            (valueChange)="state($event)"
            variant="segmented"
            [emptiable]="false"
          />
          <fs-plot
            [dataset]="PARTS"
            label="Orders by state"
            [x]="X"
            [y]="Y"
            [series]="series"
            [legend]="false"
            [tooltip]="tooltip"
            (press)="press($event)"
          />
        </div>
      </div>
      <div fsColumn>
        <div fsStack [gap]="3">
          <div fsStack direction="row" [gap]="2" align="center">
            <h3 fsHeading [size]="4">{{ status() }}</h3>
            <span fsBadge size="sm" [tone]="toneOf()">{{ rows().length }}</span>
            <p
              fsText
              tone="muted"
              size="sm"
              style="margin-inline-start: auto"
              role="status"
            >
              {{ euros(rows().reduce((all, one) => all + one.sum, 0)) }}
            </p>
          </div>
          <div fsTableScroll label="Orders, {{ status() }}">
            <table fsTable size="sm" style="white-space: nowrap">
              <thead fsTableHeader>
                <tr fsTableRow>
                  <th fsTableHead>Order</th>
                  <th fsTableHead>Customer</th>
                  <th fsTableHead align="end">Sum</th>
                </tr>
              </thead>
              <tbody fsTableBody>
                @for (one of rows().slice(0, 7); track one.id) {
                  <tr fsTableRow>
                    <td fsTableCell>{{ one.id }}</td>
                    <td fsTableCell>{{ one.customer }}</td>
                    <td fsTableCell align="end">{{ euros(one.sum) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ChartRecords {
  protected readonly PARTS = PARTS;
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly series = series;
  protected readonly tooltip = tooltip;
  protected readonly euros = euros;
  protected readonly status = signal('Late');
  protected readonly press = ({ index }: { index: number }) => {
    this.status.set(PARTS[index]!.state);
  };
  protected readonly rows = computed(() =>
    ORDERS.filter((one) => one.state === this.status())
  );
  protected readonly stateItems = STATES.map((value) => ({ value, label: value }));
  protected readonly state = ([next]: string[]) => {
    if (next) this.status.set(next);
  };
  protected readonly toneOf = computed(() => TONE[this.status() as keyof typeof TONE]);
}
