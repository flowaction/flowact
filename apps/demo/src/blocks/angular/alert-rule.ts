import { Component, computed, signal } from '@angular/core';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  NumberInput,
  Select,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { bar, plotTooltip, referenceLine } from '@flowact/chart';

interface Day {
  readonly day: string;
  readonly calls: number;
}
const DAYS = Array.from({ length: 21 }, (_, i): Day => ({
  day: `Jan ${i + 1}`,
  calls: 24 + ((i * 17) % 31) + (i === 12 ? 26 : 0),
}));
const WAYS = [
  { value: 'over', label: 'more than' },
  { value: 'under', label: 'fewer than' },
];
const TELL = [
  { value: 'mail', label: 'by email' },
  { value: 'phone', label: 'on my phone' },
];
const series = [bar<Day>({ value: 'calls', label: 'Open questions', radius: 3 })];
const X = [{ field: 'day' as const }];
const Y = [{ min: 0, max: 100 }];
const tooltip = plotTooltip({ trigger: 'axis' });

/** Say when you want to hear about a number. The chart shows how often that would have been. */
@Component({
  selector: 'app-alert-rule',
  imports: [
    Alert,
    AlertDescription,
    AlertTitle,
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    NumberInput,
    Plot,
    Select,
    Stack,
    Text,
  ],
  template: `
    <div fsCard>
      <div fsCardHeader><h3 fsCardTitle>Open questions</h3></div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <div fsStack direction="row" [gap]="2" align="center" wrap>
            <p fsText>Tell me when there are</p>
            <fs-select
              aria-label="Over or under"
              size="sm"
              [items]="WAYS"
              [value]="way()"
              (valueChange)="overOrUnder($event)"
            />
            <div style="inline-size: 96px">
              <fs-number-input
                size="sm"
                [min]="0"
                [max]="100"
                [step]="5"
                [value]="limit()"
                (valueChange)="limit.set($event ?? 0)"
                [aria]="{ 'aria-label': 'Limit' }"
              />
            </div>
            <fs-select
              aria-label="How"
              size="sm"
              [items]="TELL"
              [value]="tell()"
              (valueChange)="how($event)"
            />
            <button
              fsButton
              size="sm"
              variant="primary"
              (press)="toast.success('You will hear about it')"
            >
              Save
            </button>
          </div>
          <fs-plot
            [dataset]="DAYS"
            [references]="line()"
            label="Open questions by day, and your limit"
            [x]="X"
            [y]="Y"
            [series]="series"
            [legend]="false"
            [tooltip]="tooltip"
          />
          <div fsAlert [tone]="hits().length > 7 ? 'warning' : 'info'">
            <div fsAlertTitle>
              {{
                hits().length
                  ? '' + hits().length + ' of the last 21 days'
                  : 'Not once in 21 days'
              }}
            </div>
            <div fsAlertDescription>{{ text() }}</div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class AlertRule {
  protected readonly WAYS = WAYS;
  protected readonly TELL = TELL;
  protected readonly toast = toast;
  protected readonly DAYS = DAYS;
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly series = series;
  protected readonly tooltip = tooltip;
  protected readonly way = signal('over');
  protected readonly limit = signal(50);
  protected readonly tell = signal('mail');
  protected readonly line = computed(() => [
    referenceLine({
      y: this.limit(),
      label: 'Your limit',
      labelAt: 'start',
      dash: [4, 3],
    }),
  ]);
  protected readonly hits = computed(() =>
    DAYS.filter(({ calls }) =>
      this.way() === 'over' ? calls > this.limit() : calls < this.limit()
    )
  );
  protected readonly overOrUnder = (next: string | null) => {
    if (next) this.way.set(next);
  };
  protected readonly how = (next: string | null) => {
    if (next) this.tell.set(next);
  };
  protected readonly text = computed(() =>
    this.hits().length > 7
      ? 'That is a lot of messages. Try another limit.'
      : this.hits().length
        ? `You would have heard on ${this.hits()
            .slice(0, 4)
            .map(({ day }) => day)
            .join(', ')}${this.hits().length > 4 ? ' and more' : ''}.`
        : 'Try another limit if you want to hear about it earlier.'
  );
}
