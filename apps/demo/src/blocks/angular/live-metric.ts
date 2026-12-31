import { Component, computed, effect, signal } from '@angular/core';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Stack,
  Stat,
  StatDescription,
  StatLabel,
  StatValue,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { line } from '@flowact/chart';

interface Point {
  readonly at: string;
  readonly people: number;
}
const START: readonly Point[] = Array.from({ length: 24 }, (_, i) => ({
  at: String(i),
  people: 210 + ((i * 37) % 60),
}));
const X = [{ field: 'at' as const, position: 'none' as const }];
const Y = [{ min: 0, max: 350, size: 36 }];
const SERIES = [
  line<Point>({ value: 'people', label: 'People', marks: false, area: true }),
];

/** A number that moves by itself, with the last minute behind it. Hold it to read it. */
@Component({
  selector: 'app-live-metric',
  imports: [
    Badge,
    Button,
    Card,
    CardContent,
    Plot,
    Stack,
    Stat,
    StatDescription,
    StatLabel,
    StatValue,
  ],
  template: `
    <div fsCard style="max-inline-size: 600px; margin-inline: auto">
      <div fsCardContent>
        <div fsStack [gap]="4">
          <div fsStack direction="row" [gap]="3" align="start" justify="between" wrap>
            <dl fsStat size="lg">
              <dt fsStatLabel>On the site now</dt>
              <dd fsStatValue>{{ now() }}</dd>
              <dd fsStatDescription>{{ text() }}, at most {{ most() }}</dd>
            </dl>
            <div fsStack direction="row" [gap]="2" align="center">
              <span fsBadge role="status" [tone]="on() ? 'success' : 'warning'">
                {{ on() ? 'Live' : 'Held' }}
              </span>
              <button fsButton size="sm" (press)="on.set(!on())">
                {{ on() ? 'Hold' : 'Go on' }}
              </button>
            </div>
          </div>
          <div style="--fs-chart-height: 140px">
            <fs-plot
              [dataset]="points()"
              label="People on the site"
              [x]="X"
              [y]="Y"
              [series]="SERIES"
              [legend]="false"
            />
          </div>
        </div>
      </div>
    </div>
  `,
})
export class LiveMetric {
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly SERIES = SERIES;
  protected readonly points = signal(START);
  protected readonly on = signal(true);
  protected readonly now = computed(() => this.points().at(-1)!.people);
  protected readonly before = computed(() => this.points().at(-2)!.people);
  protected readonly most = computed(() =>
    Math.max(...this.points().map(({ people }) => people))
  );
  protected readonly text = computed(() =>
    this.now() === this.before()
      ? 'As a moment ago'
      : `${Math.abs(this.now() - this.before())} ${this.now() > this.before() ? 'more' : 'fewer'} than a moment ago`
  );

  constructor() {
    // Stands in for the news from your server.
    effect((onCleanup) => {
      if (!this.on()) return;
      const timer = setInterval(() => {
        this.points.update((all) => {
          const last = all.at(-1)!;
          const next = Math.max(
            120,
            Math.min(330, last.people + ((Number(last.at) * 53) % 41) - 20)
          );
          return [...all.slice(1), { at: String(Number(last.at) + 1), people: next }];
        });
      }, 1500);
      onCleanup(() => clearInterval(timer));
    });
  }
}
