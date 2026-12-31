import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Stack,
  Stat,
  StatLabel,
  StatValue,
  Switch,
  Text,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { line, plotTooltip } from '@flowact/chart';
import { euros } from './orders.ts';

interface Day {
  readonly day: string;
  readonly now: number;
  readonly before: number;
}
const DAYS: readonly Day[] = Array.from({ length: 28 }, (_, i) => ({
  day: `Day ${i + 1}`,
  now: 480 + ((i * 83) % 260) + i * 9,
  before: 520 + ((i * 59) % 240) + i * 3,
}));
const X = [{ field: 'day' as const }];
const Y = [{ min: 0, format: (sum: unknown) => euros(Number(sum)), size: 60 }];
const tooltip = plotTooltip({ trigger: 'axis' });

/** This month over the month before it, day by day, with the difference in words. */
@Component({
  selector: 'app-comparison-chart',
  imports: [
    Badge,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Plot,
    Stack,
    Stat,
    StatLabel,
    StatValue,
    Switch,
    Text,
  ],
  template: `
    <div fsCard>
      <div fsCardHeader><h3 fsCardTitle>Sales</h3></div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <div fsStack direction="row" [gap]="5" align="end" justify="between" wrap>
            <div fsStack direction="row" [gap]="3" align="end" wrap>
              <dl fsStat>
                <dt fsStatLabel>January, 28 days</dt>
                <dd fsStatValue>{{ euros(now) }}</dd>
              </dl>
              @if (both()) {
                <div fsStack direction="row" [gap]="2" align="center">
                  <span fsBadge [tone]="now > before ? 'success' : 'danger'">
                    {{ now > before ? '+' : '' }}{{ text }}%
                  </span>
                  <p fsText size="sm" tone="muted">December had {{ euros(before) }}</p>
                </div>
              }
            </div>
            <div fsStack direction="row" [gap]="4" wrap>
              <fs-switch label="December too" [(checked)]="both" />
              <fs-switch label="Add the days up" [(checked)]="grow" />
            </div>
          </div>
          <fs-plot
            [dataset]="days()"
            label="Sales by day of the month"
            [x]="X"
            [y]="Y"
            [series]="series()"
            [tooltip]="tooltip"
          />
        </div>
      </div>
    </div>
  `,
})
export class ComparisonChart {
  protected readonly euros = euros;
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly tooltip = tooltip;
  protected readonly both = signal(true);
  protected readonly grow = signal(false);
  protected readonly days = computed(() => {
    let now = 0,
      before = 0;
    return this.grow()
      ? DAYS.map((one): Day => ({
          day: one.day,
          now: (now += one.now),
          before: (before += one.before),
        }))
      : DAYS;
  });
  protected readonly series = computed(() => [
    line<Day>({ value: 'now', label: 'January', marks: false }),
    ...(this.both()
      ? [
          line<Day>({
            value: 'before',
            label: 'December',
            marks: false,
            color: 'var(--fs-chart-2)',
          }),
        ]
      : []),
  ]);
  protected readonly now = DAYS.reduce((sum, one) => sum + one.now, 0);
  protected readonly before = DAYS.reduce((sum, one) => sum + one.before, 0);
  protected readonly text = Math.round((this.now / this.before - 1) * 100);
}
