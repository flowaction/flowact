import { Component } from '@angular/core';
import {
  Card,
  CardContent,
  Columns,
  Stat,
  StatChange,
  StatLabel,
  StatValue,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { line } from '@flowact/chart';

interface Point {
  readonly day: string;
  readonly value: number;
}
const series = [
  line<Point>({
    value: 'value',
    label: 'Value',
    area: true,
    curve: 'monotoneX',
    marks: false,
  }),
];
const X = [{ field: 'day' as const, position: 'none' as const }];
const Y = [{ position: 'none' as const }];
const NUMBERS = [
  {
    label: 'Visits',
    value: '8,420',
    change: '9%',
    up: true,
    line: [40, 44, 41, 52, 58, 55, 63, 70, 68, 76],
  },
  {
    label: 'New customers',
    value: '312',
    change: '4%',
    up: true,
    line: [22, 20, 25, 24, 28, 27, 31, 30, 33, 35],
  },
  {
    label: 'Open questions',
    value: '27',
    change: '11',
    up: false,
    line: [60, 58, 61, 50, 47, 44, 40, 33, 30, 27],
  },
].map((one) => ({
  ...one,
  points: one.line.map((value, i): Point => ({ day: `Jan ${i + 1}`, value })),
}));

/** A number with the line that led to it. */
@Component({
  selector: 'app-kpi-spark',
  imports: [Card, CardContent, Columns, Plot, Stat, StatChange, StatLabel, StatValue],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 3 }" [gap]="4">
      @for (row of NUMBERS; track row.label) {
        <div fsCard size="sm">
          <div fsCardContent>
            <dl fsStat>
              <dt fsStatLabel>{{ row.label }}</dt>
              <dd fsStatValue>{{ row.value }}</dd>
              <dd fsStatChange [direction]="row.up ? 'up' : 'down'" tone="success">
                {{ row.change }}
              </dd>
            </dl>
            <div style="--fs-chart-height: 64px">
              <fs-plot
                [dataset]="row.points"
                label="{{ row.label }}, ten days"
                [x]="X"
                [y]="Y"
                [series]="series"
                [legend]="false"
              />
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class KpiSpark {
  protected readonly NUMBERS = NUMBERS;
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly series = series;
}
