import { Component, computed, signal } from '@angular/core';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
  ToggleGroup,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { heatmap } from '@flowact/chart';

interface Hour {
  readonly day: string;
  readonly hour: string;
  readonly calls: number;
}
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const HOURS = ['08', '09', '10', '11', '12', '13', '14', '15', '16', '17'];
const make = (kind: number) =>
  DAYS.flatMap((day, d) =>
    HOURS.map((hour, h): Hour => ({
      day,
      hour,
      calls: Math.max(
        0,
        Math.round(
          (h > 0 && h < 4 ? 14 : h > 5 ? 9 : 4) +
            ((d * 5 + h * 3 + kind) % 7) -
            (d === 4 ? 5 : 0) +
            (kind ? (h > 5 ? 6 : -5) : 0)
        )
      ),
    }))
  );
const DATA = { calls: make(0), letters: make(3) };
const WHAT = [
  { value: 'calls', label: 'Calls' },
  { value: 'letters', label: 'Messages' },
];
const X = [{ field: 'hour' as const, label: 'Hour' }];
const Y = [
  {
    scale: 'band' as const,
    field: 'day' as const,
    reverse: true,
    label: 'Day',
    size: 44,
  },
];

/** When it is busy: each hour of each day, and the best time in words. */
@Component({
  selector: 'app-heatmap-card',
  imports: [
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Plot,
    Stack,
    ToggleGroup,
  ],
  template: `
    <div fsCard>
      <div fsCardHeader>
        <h3 fsCardTitle>When people reach out</h3>
        <p fsCardDescription>
          Busiest: {{ most().day }} at {{ most().hour }}:00, {{ most().calls }} in an
          hour
        </p>
      </div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <fs-toggle-group
            label="What"
            size="sm"
            [items]="WHAT"
            [value]="[what()]"
            (valueChange)="onChange($event)"
            variant="segmented"
            [emptiable]="false"
            style="align-self: start"
          />
          @for (key of [what()]; track key) {
            <fs-plot
              [dataset]="DATA[what()]"
              label="By day and hour"
              [x]="X"
              [y]="Y"
              [series]="series()"
            />
          }
        </div>
      </div>
    </div>
  `,
})
export class HeatmapCard {
  protected readonly WHAT = WHAT;
  protected readonly DATA = DATA;
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly what = signal<'calls' | 'letters'>('calls');
  protected readonly series = computed(() => [
    heatmap<Hour>({
      value: 'calls',
      label: WHAT.find(({ value }) => value === this.what())!.label,
    }),
  ]);
  protected readonly most = computed(() =>
    DATA[this.what()].reduce((a, b) => (b.calls > a.calls ? b : a))
  );
  protected readonly onChange = ([next]: string[]) => {
    if (next) this.what.set(next as 'calls' | 'letters');
  };
}
