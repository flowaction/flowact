import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Stack,
  Stat,
  StatLabel,
  StatValue,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { bar, line } from '@flowact/chart';

interface Day {
  readonly day: string;
  readonly ideal: number;
  readonly left?: number;
}
const LEFT = [48, 46, 41, 41, 35, 33, 27];
const DAYS = 10;
const X = [{ field: 'day' as const }];
const Y = [{ min: 0, label: 'Hours', size: 44 }];
const SERIES = [
  bar<Day>({ value: 'left', label: 'Left', radius: 3 }),
  line<Day>({
    value: 'ideal',
    label: 'To be in time',
    marks: false,
    color: 'var(--fs-chart-2)',
  }),
];

/** Work that is left, day by day, against the line that would finish it in time. */
@Component({
  selector: 'app-burndown-card',
  imports: [
    Badge,
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Plot,
    Stack,
    Stat,
    StatLabel,
    StatValue,
  ],
  template: `
    <div fsCard>
      <div fsCardHeader><h3 fsCardTitle>Hours left</h3></div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <div fsStack direction="row" [gap]="5" align="center" wrap>
            <dl fsStat>
              <dt fsStatLabel>Left today</dt>
              <dd fsStatValue>{{ left() }}</dd>
            </dl>
            <dl fsStat>
              <dt fsStatLabel>Needed each day</dt>
              <dd fsStatValue>{{ need() }}</dd>
            </dl>
            <span fsBadge role="status" [tone]="late() > 0 ? 'warning' : 'success'">
              {{ text() }}
            </span>
            <div fsStack direction="row" [gap]="2" style="margin-inline-start: auto">
              <button
                fsButton
                size="sm"
                [disabled]="!done()"
                (press)="done.set(done() - 3)"
              >
                Undo
              </button>
              <button
                fsButton
                size="sm"
                variant="primary"
                [disabled]="left() < 3"
                (press)="done.set(done() + 3)"
              >
                3 hours done
              </button>
            </div>
          </div>
          <fs-plot
            [dataset]="days()"
            label="Hours left by day"
            [x]="X"
            [y]="Y"
            [series]="SERIES"
          />
        </div>
      </div>
    </div>
  `,
})
export class BurndownCard {
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly SERIES = SERIES;
  protected readonly done = signal(0);
  protected readonly days = computed(() =>
    Array.from({ length: DAYS + 1 }, (_, i): Day => ({
      day: i ? `Day ${i}` : 'Start',
      ideal: 48 - (48 / DAYS) * i,
      ...(i < LEFT.length && {
        left: LEFT[i]! - (i === LEFT.length - 1 ? this.done() : 0),
      }),
    }))
  );
  protected readonly left = computed(() => LEFT.at(-1)! - this.done());
  protected readonly need = computed(
    () => Math.ceil((this.left() / (DAYS - LEFT.length + 1)) * 10) / 10
  );
  protected readonly late = computed(
    () => this.left() - this.days()[LEFT.length - 1]!.ideal
  );
  protected readonly text = computed(() =>
    this.late() > 0 ? `${Math.round(this.late())} hours behind` : 'In time'
  );
}
