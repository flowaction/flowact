import { Component, computed, signal } from '@angular/core';
import { Column, Columns, Stack, Switch, Text, ToggleGroup } from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { line } from '@flowact/chart';

interface Week {
  readonly week: string;
  readonly hours: number;
}
const TEAMS = [
  { name: 'Glass', hours: [32, 36, 41, 38, 44, 40] },
  { name: 'Heating', hours: [18, 22, 20, 28, 26, 30] },
  { name: 'Lights', hours: [12, 10, 16, 14, 9, 11] },
  { name: 'Doors', hours: [28, 24, 25, 19, 16, 12] },
].map(({ name, hours }) => ({
  name,
  weeks: hours.map((each, i): Week => ({ week: `W${i + 1}`, hours: each })),
  last: hours.at(-1)!,
  change: hours.at(-1)! - hours[0]!,
}));
const X = [{ field: 'week' as const }];
const SERIES = [
  line<Week>({ value: 'hours', label: 'Hours', marks: false, area: true }),
];
const SORTS = [
  { value: 'name', label: 'Name' },
  { value: 'last', label: 'Hours now' },
  { value: 'change', label: 'Change' },
];

/** The same line for each team on the same scale, so they can be compared. */
@Component({
  selector: 'app-small-multiples',
  imports: [Column, Columns, Plot, Stack, Switch, Text, ToggleGroup],
  template: `
    <div fsStack [gap]="4">
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <fs-toggle-group
          label="Sort by"
          size="sm"
          [items]="SORTS"
          [value]="[sort()]"
          (valueChange)="sortBy($event)"
          variant="segmented"
          [emptiable]="false"
        />
        <fs-switch label="One scale for all" [(checked)]="same" />
      </div>
      <div fsColumns [columns]="{ base: 1, sm: 2 }" [gap]="4">
        @for (row of teams(); track row.name) {
          <div fsColumn style="--fs-chart-height: 140px">
            <div fsStack [gap]="2">
              <div fsStack direction="row" [gap]="2" align="center">
                <p fsText weight="medium" style="flex: 1">{{ row.name }}</p>
                <p fsText size="sm" tone="muted">
                  {{ row.last }} hours,
                  {{
                    row.change > 0
                      ? '' + row.change + ' more'
                      : '' + -row.change + ' fewer'
                  }}
                </p>
              </div>
              <fs-plot
                [dataset]="row.weeks"
                label="Hours of {{ row.name }}"
                [x]="X"
                [y]="y()"
                [series]="SERIES"
                [legend]="false"
              />
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class SmallMultiples {
  protected readonly SORTS = SORTS;
  protected readonly X = X;
  protected readonly SERIES = SERIES;
  protected readonly sort = signal('name');
  protected readonly same = signal(true);
  protected readonly teams = computed(() =>
    [...TEAMS].sort((a, b) =>
      this.sort() === 'name'
        ? a.name.localeCompare(b.name)
        : b[this.sort() as 'last'] - a[this.sort() as 'last']
    )
  );
  protected readonly y = computed(() => [
    this.same() ? { min: 0, max: 50, size: 30 } : { min: 0, size: 30 },
  ]);
  protected readonly sortBy = ([next]: string[]) => {
    if (next) this.sort.set(next);
  };
}
