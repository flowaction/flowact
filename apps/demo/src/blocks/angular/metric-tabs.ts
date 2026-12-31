import { Component, computed, signal } from '@angular/core';
import { Badge, Card, CardContent, Stack, Tabs, Text } from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { bar, plotTooltip } from '@flowact/chart';
import { euros } from './orders.ts';

interface Day {
  readonly day: string;
  readonly value: number;
}
const days = (from: number, step: number, spread: number) =>
  Array.from({ length: 14 }, (_, i): Day => ({
    day: `Jan ${i + 6}`,
    value: from + ((i * step) % spread),
  }));
const METRICS = [
  { id: 'sales', name: 'Sales', change: 9, days: days(620, 137, 373), text: euros },
  { id: 'orders', name: 'Orders', change: 4, days: days(18, 7, 17), text: String },
  { id: 'back', name: 'Sent back', change: -12, days: days(1, 5, 7), text: String },
];
const X = [{ field: 'day' as const }];
const tooltip = plotTooltip({ trigger: 'axis' });

/** Three numbers in one card. Press one and the chart below shows its days. */
@Component({
  selector: 'app-metric-tabs',
  imports: [Badge, Card, CardContent, Plot, Stack, Tabs, Text],
  template: `
    <div fsCard>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <fs-tabs
            label="Numbers"
            variant="underline"
            [items]="numbersItems"
            [(value)]="id"
          />
          <div fsStack direction="row" [gap]="2" align="baseline" wrap>
            <strong fsText size="lg" weight="bold">{{ text()(total()) }}</strong>
            <span
              fsBadge
              size="sm"
              [tone]="change() > 0 || id() === 'back' ? 'success' : 'danger'"
            >
              {{ change() > 0 ? '+' : '' }}{{ change() }}%
            </span>
            <p fsText size="sm" tone="muted">in 14 days, {{ shown2() }} a day</p>
          </div>
          @for (key of [id()]; track key) {
            <fs-plot
              [dataset]="shown()"
              label="{{ name() }} by day"
              [x]="X"
              [y]="y()"
              [series]="series()"
              [legend]="false"
              [tooltip]="tooltip"
            />
          }
        </div>
      </div>
    </div>
  `,
})
export class MetricTabs {
  protected readonly X = X;
  protected readonly tooltip = tooltip;
  protected readonly id = signal('sales');
  protected readonly name = computed(
    () => METRICS.find((one) => one.id === this.id())!.name
  );
  protected readonly shown = computed(
    () => METRICS.find((one) => one.id === this.id())!.days
  );
  protected readonly text = computed(
    () => METRICS.find((one) => one.id === this.id())!.text
  );
  protected readonly change = computed(
    () => METRICS.find((one) => one.id === this.id())!.change
  );
  protected readonly total = computed(() =>
    this.shown().reduce((sum, one) => sum + one.value, 0)
  );
  protected readonly series = computed(() => [
    bar<Day>({ value: 'value', label: this.name(), radius: 3 }),
  ]);
  protected readonly y = computed(() => [
    { min: 0, size: 60, format: (is: unknown) => this.text()(Number(is)) },
  ]);
  protected readonly numbersItems = METRICS.map((one) => ({
    value: one.id,
    label: one.name,
  }));
  protected readonly shown2 = computed(() =>
    this.text()(Math.round(this.total() / 14))
  );
}
