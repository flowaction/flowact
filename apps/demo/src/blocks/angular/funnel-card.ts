import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Column,
  Columns,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  ToggleGroup,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { funnel, plotTooltip } from '@flowact/chart';

interface Step {
  readonly step: string;
  readonly people: number;
}
const STEPS = ['Opened the page', 'Chose a day', 'Gave an address', 'Booked'];
const COUNTS: Readonly<Record<string, readonly number[]>> = {
  computer: [4200, 2810, 2320, 1980],
  phone: [6900, 3650, 1240, 890],
};
const DEVICES = [
  { value: 'computer', label: 'Computer' },
  { value: 'phone', label: 'Phone' },
];
const series = [
  funnel<Step>({
    category: 'step',
    value: 'people',
    label: 'People',
    gap: 4,
    cornerRadius: 4,
    orientation: 'horizontal',
  }),
];
const tooltip = plotTooltip();

/** Where people stop on the way: how many are left at each step, and the step that loses the most. */
@Component({
  selector: 'app-funnel-card',
  imports: [
    Badge,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Column,
    Columns,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Plot,
    Stack,
    ToggleGroup,
  ],
  template: `
    <div fsCard>
      <div fsCardHeader>
        <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
          <h3 fsCardTitle>Bookings</h3>
          <fs-toggle-group
            label="Device"
            size="sm"
            [items]="DEVICES"
            [value]="[on()]"
            (valueChange)="device($event)"
            variant="segmented"
            [emptiable]="false"
          />
        </div>
      </div>
      <div fsCardContent>
        <div
          fsColumns
          [columns]="{ base: 1, md: 5 }"
          [gap]="5"
          style="align-items: center"
        >
          <div fsColumn [span]="{ base: 1, md: 3 }">
            <fs-plot
              [dataset]="steps()"
              label="People left at each step"
              [series]="series"
              [legend]="false"
              [tooltip]="tooltip"
            />
          </div>
          <div fsColumn [span]="{ base: 1, md: 2 }">
            <ul fsItemList divided>
              @for (row of steps(); track row.step; let i = $index) {
                <li>
                  <div fsItem size="sm">
                    <div fsItemContent>
                      <div fsItemTitle>{{ row.step }}</div>
                      <p fsItemDescription>
                        {{ row.people.toLocaleString('en-US') }} people
                      </p>
                    </div>
                    @if (i > 0) {
                      <div fsItemActions>
                        <span
                          fsBadge
                          size="sm"
                          [tone]="i === worst() ? 'danger' : 'success'"
                        >
                          {{ text(i) }}% stay
                        </span>
                      </div>
                    }
                  </div>
                </li>
              }
            </ul>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class FunnelCard {
  protected readonly DEVICES = DEVICES;
  protected readonly series = series;
  protected readonly tooltip = tooltip;
  protected readonly on = signal('phone');
  protected readonly steps = computed(() =>
    STEPS.map((step, i): Step => ({ step, people: COUNTS[this.on()]![i]! }))
  );
  protected readonly kept = computed(() =>
    this.steps().map(({ people }, i) => (i ? people / this.steps()[i - 1]!.people : 1))
  );
  protected readonly worst = computed(() =>
    this.kept().indexOf(Math.min(...this.kept()))
  );
  protected readonly device = ([next]: string[]) => {
    if (next) this.on.set(next);
  };
  protected readonly text = (i: number) => Math.round(this.kept()[i]! * 100);
}
