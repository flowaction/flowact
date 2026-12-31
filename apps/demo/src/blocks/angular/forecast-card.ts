import { Component, computed, signal } from '@angular/core';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Slider,
  Stack,
  Switch,
  Text,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { line, plotTooltip, referenceLine } from '@flowact/chart';
import { euros } from './orders.ts';

interface Month {
  readonly month: string;
  readonly sold?: number;
  readonly likely?: number;
  readonly low?: number;
  readonly high?: number;
}
const SOLD = [31, 34, 33, 38, 41, 40, 45];
const NAMES = [
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
];
const X = [{ field: 'month' as const }];
const Y = [{ min: 0, size: 60, format: (sum: unknown) => euros(Number(sum) * 1000) }];
const tooltip = plotTooltip({ trigger: 'axis' });
const REFERENCES = [referenceLine({ x: 'Jan', label: 'Today', dash: [4, 3] })];

/** What was sold, and where it goes if nothing changes, with the best and the worst case. */
@Component({
  selector: 'app-forecast-card',
  imports: [
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Plot,
    Slider,
    Stack,
    Switch,
    Text,
  ],
  template: `
    <div fsCard>
      <div fsCardHeader>
        <h3 fsCardTitle>Sales until May</h3>
        <p fsCardDescription>May is likely to bring {{ text() }}</p>
      </div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <div fsStack direction="row" [gap]="5" align="center" wrap>
            <div fsStack [gap]="1" style="flex: 1 1 220px">
              <p fsText size="sm">Growth in a month: {{ grow() }}%</p>
              <fs-slider
                [min]="-5"
                [max]="10"
                [(value)]="grow"
                [aria]="{ 'aria-label': 'Growth in a month' }"
              />
            </div>
            <fs-switch label="Best and worst case" [(checked)]="edges" />
          </div>
          <fs-plot
            [dataset]="months()"
            label="Sold and expected by month"
            [x]="X"
            [y]="Y"
            [series]="series()"
            [references]="REFERENCES"
            [tooltip]="tooltip"
          />
        </div>
      </div>
    </div>
  `,
})
export class ForecastCard {
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly REFERENCES = REFERENCES;
  protected readonly tooltip = tooltip;
  protected readonly grow = signal(4);
  protected readonly edges = signal(true);
  protected readonly last = SOLD.at(-1)!;
  protected readonly months = computed(() =>
    NAMES.map((month, i): Month => {
      const ahead = i - SOLD.length + 1;
      const likely = this.last * (1 + this.grow() / 100) ** ahead;
      return {
        month,
        ...(ahead <= 0 && { sold: SOLD[i]! }),
        ...(ahead >= 0 && {
          likely,
          low: likely * (1 - 0.05 * ahead),
          high: likely * (1 + 0.05 * ahead),
        }),
      };
    })
  );
  protected readonly series = computed(() => [
    line<Month>({ value: 'sold', label: 'Sold' }),
    line<Month>({
      value: 'likely',
      label: 'Likely',
      marks: false,
      color: 'var(--fs-chart-2)',
    }),
    ...(this.edges()
      ? [
          line<Month>({
            value: 'high',
            label: 'Best case',
            marks: false,
            color: 'var(--fs-chart-3)',
          }),
          line<Month>({
            value: 'low',
            label: 'Worst case',
            marks: false,
            color: 'var(--fs-chart-4)',
          }),
        ]
      : []),
  ]);
  protected readonly text = computed(() =>
    euros(Math.round(this.months().at(-1)!.likely!) * 1000)
  );
}
