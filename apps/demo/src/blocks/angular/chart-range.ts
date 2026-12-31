import { Component, computed, signal } from '@angular/core';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DatePicker,
  type DateRange,
  Stack,
  Stat,
  StatDescription,
  StatLabel,
  StatValue,
  ToggleGroup,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { bar, plotTooltip } from '@flowact/chart';

interface Day {
  readonly iso: string;
  readonly day: string;
  readonly sales: number;
}
const short = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const iso = (back: number) =>
  new Date(Date.UTC(2027, 0, 31 - back)).toISOString().slice(0, 10);
const DAYS: readonly Day[] = Array.from({ length: 60 }, (_, i) => ({
  iso: iso(59 - i),
  day: short.format(Date.parse(iso(59 - i))),
  sales: 420 + ((i * 97) % 380) + i * 6,
}));
const LENGTHS = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '60', label: '60 days' },
];
const euros = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});
const series = [bar<Day>({ value: 'sales', label: 'Sales', radius: 3 })];
const X = [{ field: 'day' as const }];
const Y = [{ format: (sum: unknown) => euros.format(Number(sum)), size: 60 }];
const tooltip = plotTooltip({ trigger: 'axis' });

/** A chart whose days you choose. The number above it counts the same days. */
@Component({
  selector: 'app-chart-range',
  imports: [
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    DatePicker,
    Plot,
    Stack,
    Stat,
    StatDescription,
    StatLabel,
    StatValue,
    ToggleGroup,
  ],
  template: `
    <div fsCard>
      <div fsCardHeader>
        <h3 fsCardTitle>Sales</h3>
        <p fsCardDescription>{{ days().length }} days</p>
      </div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <div fsStack direction="row" [gap]="3" justify="between" align="center" wrap>
            <dl fsStat>
              <dt fsStatLabel>Total</dt>
              <dd fsStatValue>
                {{ euros.format(days().reduce((sum, one) => sum + one.sales, 0)) }}
              </dd>
              <dd fsStatDescription>
                {{
                  euros.format(
                    days().length
                      ? days().reduce((sum, one) => sum + one.sales, 0) / days().length
                      : 0
                  )
                }}
                a day
              </dd>
            </dl>
            <div fsStack direction="row" [gap]="2" wrap>
              <fs-toggle-group
                label="Length"
                [items]="LENGTHS"
                [value]="length() ? [length()!.value] : []"
                (valueChange)="onChange($event)"
                variant="segmented"
              />
              <fs-date-picker
                range
                [min]="iso(59)"
                [max]="iso(0)"
                [(value)]="range"
                [aria]="{ 'aria-label': 'Days' }"
              />
            </div>
          </div>
          <fs-plot
            [dataset]="days()"
            label="Sales by day"
            [x]="X"
            [y]="Y"
            [series]="series"
            [legend]="false"
            [tooltip]="tooltip"
          />
        </div>
      </div>
    </div>
  `,
})
export class ChartRange {
  protected readonly euros = euros;
  protected readonly LENGTHS = LENGTHS;
  protected readonly iso = iso;
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly series = series;
  protected readonly tooltip = tooltip;
  protected readonly range = signal<DateRange | null>({ start: iso(29), end: iso(0) });
  protected readonly days = computed(() =>
    DAYS.filter(
      (one) =>
        !this.range() ||
        ((!this.range()!.start || one.iso >= this.range()!.start!) &&
          (!this.range()!.end || one.iso <= this.range()!.end!))
    )
  );
  protected readonly length = computed(() =>
    LENGTHS.find(
      ({ value }) =>
        this.range()?.end === iso(0) && this.range()!.start === iso(Number(value) - 1)
    )
  );
  protected readonly onChange = ([next]: string[]) => {
    if (next) this.range.set({ start: iso(Number(next) - 1), end: iso(0) });
  };
}
