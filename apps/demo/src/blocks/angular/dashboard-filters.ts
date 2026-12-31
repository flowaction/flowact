import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Columns,
  Select,
  Stack,
  Stat,
  StatLabel,
  StatValue,
  ToggleGroup,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { bar, pie, plotTooltip } from '@flowact/chart';

const TEAMS = ['Design', 'Field', 'Office'];
const KINDS = ['Planned', 'Repair', 'Meeting'];
const WEEKS = ['Jan 4', 'Jan 11', 'Jan 18', 'Jan 25'];
const WORK = WEEKS.flatMap((week, w) =>
  TEAMS.flatMap((team, t) =>
    KINDS.map((kind, k) => ({
      week,
      team,
      kind,
      hours: 12 + ((w * 11 + t * 17 + k * 23) % 40),
    }))
  )
);
const asItems = (list: readonly string[]) =>
  list.map((value) => ({ value, label: value }));
const weekSeries = [
  bar<{ week: string; hours: number }>({ value: 'hours', label: 'Hours', radius: 3 }),
];
const kindSeries = [
  pie<{ kind: string; hours: number }>({
    category: 'kind',
    value: 'hours',
    innerRadius: '60%',
    label: 'Hours',
  }),
];
const X = [{ field: 'week' as const }];
const tooltip = plotTooltip();

/** One row of filters that every card of the page follows. */
@Component({
  selector: 'app-dashboard-filters',
  imports: [
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Columns,
    Plot,
    Select,
    Stack,
    Stat,
    StatLabel,
    StatValue,
    ToggleGroup,
  ],
  template: `
    <div fsStack [gap]="4">
      <div fsStack direction="row" [gap]="2" align="center" wrap>
        <fs-select
          aria-label="Team"
          [items]="teamItems"
          placeholder="Every team"
          clearable
          [(value)]="team"
        />
        <fs-toggle-group
          label="Kind of work"
          [items]="kindOfWorkItems"
          [(value)]="kinds"
          multiple
          [emptiable]="false"
          variant="outline"
        />
        <button
          fsButton
          variant="ghost"
          [disabled]="!team() && kinds().length === KINDS.length"
          (press)="team.set(null); kinds.set(KINDS)"
        >
          Reset
        </button>
      </div>
      <div fsColumns [columns]="{ base: 1, md: 3 }" [gap]="4">
        <div fsCard size="sm">
          <div fsCardContent>
            <dl fsStat size="lg">
              <dt fsStatLabel>Hours</dt>
              <dd fsStatValue>{{ total() }}</dd>
            </dl>
            <dl fsStat>
              <dt fsStatLabel>A week</dt>
              <dd fsStatValue>{{ text() }}</dd>
            </dl>
          </div>
        </div>
        <div fsCard size="sm">
          <div fsCardHeader><h3 fsCardTitle>By week</h3></div>
          <div fsCardContent style="--fs-chart-height: 180px">
            <fs-plot
              [dataset]="weeks()"
              label="Hours by week"
              [x]="X"
              [series]="weekSeries"
              [legend]="false"
              [tooltip]="tooltip"
            />
          </div>
        </div>
        <div fsCard size="sm">
          <div fsCardHeader><h3 fsCardTitle>By kind</h3></div>
          <div fsCardContent style="--fs-chart-height: 180px">
            <fs-plot
              [dataset]="parts()"
              label="Hours by kind"
              [series]="kindSeries"
              [tooltip]="tooltip"
            />
          </div>
        </div>
      </div>
    </div>
  `,
})
export class DashboardFilters {
  protected readonly KINDS = KINDS;
  protected readonly X = X;
  protected readonly weekSeries = weekSeries;
  protected readonly tooltip = tooltip;
  protected readonly kindSeries = kindSeries;
  protected readonly team = signal<string | null>(null);
  protected readonly kinds = signal<readonly string[]>(KINDS);
  protected readonly work = computed(() =>
    WORK.filter(
      (one) =>
        (!this.team() || one.team === this.team()!) && this.kinds().includes(one.kind)
    )
  );
  protected readonly weeks = computed(() =>
    WEEKS.map((week) => ({
      week,
      hours: this.work()
        .filter((one) => one.week === week)
        .reduce((sum, one) => sum + one.hours, 0),
    }))
  );
  protected readonly parts = computed(() =>
    this.kinds().map((kind) => ({
      kind,
      hours: this.work()
        .filter((one) => one.kind === kind)
        .reduce((sum, one) => sum + one.hours, 0),
    }))
  );
  protected readonly total = computed(() =>
    this.weeks().reduce((sum, one) => sum + one.hours, 0)
  );
  protected readonly teamItems = asItems(TEAMS);
  protected readonly kindOfWorkItems = asItems(KINDS);
  protected readonly text = computed(() => Math.round(this.total() / WEEKS.length));
}
