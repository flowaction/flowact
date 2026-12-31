import { Component, computed, signal } from '@angular/core';
import { Button, Field, NumberInput, Slider, Stack, Text } from '@flowact/ui-angular';

const STEP = 50,
  MAX = 1000;
const PRICES = Array.from({ length: 180 }, (_, i) =>
  Math.round(80 + 860 * (((i * 61) % 180) / 180) ** 1.7)
);
const BINS = Array.from(
  { length: MAX / STEP },
  (_, i) => PRICES.filter((price) => price >= i * STEP && price < (i + 1) * STEP).length
);
const TALLEST = Math.max(...BINS);
const euros = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

/** From and to, by hand or with the slider, over the picture of how many there are at each price. */
@Component({
  selector: 'app-range-filter',
  imports: [Button, Field, NumberInput, Slider, Stack, Text],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 420px; margin-inline: auto">
      <div fsStack [gap]="1">
        <div
          aria-hidden="true"
          style="display: flex; align-items: end; gap: 2px; block-size: 90px"
        >
          @for (count of BINS; track $index; let i = $index) {
            <span
              style="flex: 1; min-block-size: 2px; border-radius: 2px 2px 0 0; background: var(--fs-primary)"
              [style.block-size]="'' + (count / TALLEST) * 100 + '%'"
              [style.opacity]="i * STEP >= from() && (i + 1) * STEP <= to() ? 1 : 0.25"
            ></span>
          }
        </div>
        <fs-slider
          [thumbLabels]="['From', 'To']"
          [min]="0"
          [max]="MAX"
          [step]="STEP"
          [format]="(value) => euros.format(value)"
          [(value)]="range"
          [aria]="{ 'aria-label': 'Price' }"
        />
      </div>
      <div fsStack direction="row" [gap]="3" align="end">
        <fs-field label="From">
          <fs-number-input
            [min]="0"
            [max]="to()"
            [step]="STEP"
            suffix="EUR"
            [value]="from()"
            (valueChange)="onChange($event)"
          />
        </fs-field>
        <fs-field label="To">
          <fs-number-input
            [min]="from()"
            [max]="MAX"
            [step]="STEP"
            suffix="EUR"
            [value]="to()"
            (valueChange)="onChange2($event)"
          />
        </fs-field>
      </div>
      <div fsStack direction="row" [gap]="3" align="center" justify="between">
        <p fsText role="status">{{ found() }} of {{ PRICES.length }} rooms</p>
        <button
          fsButton
          variant="ghost"
          size="sm"
          [disabled]="from() === 0 && to() === MAX"
          (press)="range.set([0, MAX])"
        >
          Any price
        </button>
      </div>
    </div>
  `,
})
export class RangeFilter {
  protected readonly BINS = BINS;
  protected readonly TALLEST = TALLEST;
  protected readonly STEP = STEP;
  protected readonly MAX = MAX;
  protected readonly euros = euros;
  protected readonly PRICES = PRICES;
  protected readonly range = signal<readonly number[]>([100, 450]);
  protected readonly from = computed(() => this.range()[0]!);
  protected readonly to = computed(() => this.range()[1]!);
  protected readonly found = computed(
    () => PRICES.filter((price) => price >= this.from() && price <= this.to()).length
  );
  protected readonly onChange = (next: number | null) => {
    this.range.set([Math.min(next ?? 0, this.to()), this.to()]);
  };
  protected readonly onChange2 = (next: number | null) => {
    this.range.set([this.from(), Math.max(next ?? MAX, this.from())]);
  };
}
