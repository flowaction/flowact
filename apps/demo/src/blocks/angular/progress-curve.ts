import { Component, computed, signal } from '@angular/core';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Slider,
  Stack,
  Stat,
  StatDescription,
  StatLabel,
  StatValue,
  Text,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { line, plotTooltip, referenceLine } from '@flowact/chart';

interface Week {
  readonly week: string;
  readonly plan: number;
  readonly done?: number;
}
const WEEKS: readonly Week[] = [4, 11, 22, 38, 55, 71, 84, 93, 98, 100].map(
  (plan, i) => ({
    week: `Week ${i + 1}`,
    plan,
    ...(i < 6 && { done: [3, 9, 17, 30, 44, 62][i]! }),
  })
);
const X = [{ field: 'week' as const }];
const Y = [{ min: 0, max: 100, format: (is: unknown) => `${Number(is)}%`, size: 44 }];
const SERIES = [
  line<Week>({
    value: 'plan',
    label: 'Planned',
    marks: false,
    color: 'var(--fs-chart-2)',
  }),
  line<Week>({ value: 'done', label: 'Done', area: true, color: 'var(--fs-chart-1)' }),
];
const REFERENCES = [referenceLine({ x: 'Week 6', label: 'Today', dash: [4, 3] })];
const tooltip = plotTooltip({ trigger: 'axis' });

/** What should be done by now and what is done, added up week by week. */
@Component({
  selector: 'app-progress-curve',
  imports: [
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Plot,
    Slider,
    Stack,
    Stat,
    StatDescription,
    StatLabel,
    StatValue,
    Text,
  ],
  template: `
    <div fsCard>
      <div fsCardHeader><h3 fsCardTitle>Progress</h3></div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <div fsStack direction="row" [gap]="6" wrap>
            <dl fsStat>
              <dt fsStatLabel>Done</dt>
              <dd fsStatValue>62%</dd>
              <dd fsStatDescription>{{ behind }} points behind the plan</dd>
            </dl>
            <dl fsStat>
              <dt fsStatLabel>At this speed</dt>
              <dd fsStatValue>Week {{ 6 + left() }}</dd>
              <dd fsStatDescription>The plan says week 10</dd>
            </dl>
          </div>
          <fs-plot
            [dataset]="WEEKS"
            label="Planned and done, in percent"
            [x]="X"
            [y]="Y"
            [series]="SERIES"
            [references]="REFERENCES"
            [tooltip]="tooltip"
          />
          <div fsStack [gap]="1">
            <p fsText size="sm">Points a week from now on: {{ speed() }}</p>
            <fs-slider
              [min]="4"
              [max]="19"
              [(value)]="speed"
              [aria]="{ 'aria-label': 'Points a week' }"
            />
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ProgressCurve {
  protected readonly WEEKS = WEEKS;
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly SERIES = SERIES;
  protected readonly REFERENCES = REFERENCES;
  protected readonly tooltip = tooltip;
  protected readonly speed = signal(9);
  protected readonly behind = 71 - 62;
  protected readonly left = computed(() => Math.ceil((100 - 62) / this.speed()));
}
