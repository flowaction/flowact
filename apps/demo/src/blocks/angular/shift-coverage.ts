import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Button,
  Column,
  Columns,
  Heading,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Stack,
  Text,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { bar, line, plotTooltip } from '@flowact/chart';

const NEED = { Mon: 4, Tue: 4, Wed: 5, Thu: 5, Fri: 6, Sat: 7, Sun: 5 };
type Day = keyof typeof NEED;
const DAYS = Object.keys(NEED) as Day[];
const FIRST: Readonly<Record<Day, readonly string[]>> = {
  Mon: ['Ana', 'Ben', 'Chloe', 'Dai'],
  Tue: ['Ana', 'Ben', 'Eva', 'Finn'],
  Wed: ['Ben', 'Chloe', 'Dai', 'Eva', 'Finn'],
  Thu: ['Ana', 'Chloe', 'Dai', 'Gus'],
  Fri: ['Ana', 'Ben', 'Dai', 'Eva', 'Finn', 'Gus'],
  Sat: ['Ben', 'Chloe', 'Eva', 'Finn', 'Gus'],
  Sun: ['Ana', 'Chloe', 'Dai', 'Gus'],
};
const ALL = ['Ana', 'Ben', 'Chloe', 'Dai', 'Eva', 'Finn', 'Gus', 'Hugo'];
interface Row {
  readonly day: string;
  readonly have: number;
  readonly need: number;
}
const series = [
  bar<Row>({ value: 'have', label: 'Planned', radius: 3 }),
  line<Row>({
    value: 'need',
    label: 'Needed',
    curve: 'step',
    color: 'var(--fs-danger)',
  }),
];
const X = [{ field: 'day' as const }];
const Y = [{ min: 0, label: 'People' }];
const tooltip = plotTooltip({ trigger: 'axis' });

/** How many people each day needs, how many it has, and who could fill the gap. */
@Component({
  selector: 'app-shift-coverage',
  imports: [
    Avatar,
    Badge,
    Button,
    Column,
    Columns,
    Heading,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Plot,
    Stack,
    Text,
  ],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 5 }" [gap]="5">
      <div fsColumn [span]="{ base: 1, md: 3 }">
        <fs-plot
          [dataset]="rows()"
          label="People planned and needed"
          [x]="X"
          [y]="Y"
          [series]="series"
          [tooltip]="tooltip"
        />
      </div>
      <div fsColumn [span]="{ base: 1, md: 2 }">
        <div fsStack [gap]="3">
          <div fsStack direction="row" [gap]="2" align="center">
            <h3 fsHeading [size]="4">Gaps</h3>
            <span fsBadge [tone]="gaps().length ? 'danger' : 'success'" role="status">
              {{
                gaps().length
                  ? '' +
                    gaps().reduce(
                      (sum, day) => sum + NEED[day] - plan()[day].length,
                      0
                    ) +
                    ' shifts are open'
                  : 'Every day is full'
              }}
            </span>
          </div>
          @if (gaps().length) {
            <ul fsItemList divided>
              @for (day of gaps(); track day) {
                @let who =
                  ALL.filter((one) => !plan()[day].includes(one)).sort(
                    (a, b) => shifts(a) - shifts(b)
                  )[0]!;
                <li>
                  <div fsItem size="sm">
                    <div fsItemMedia>
                      <fs-avatar [name]="who" size="sm" decorative />
                    </div>
                    <div fsItemContent>
                      <div fsItemTitle>{{ day }}, {{ who }}</div>
                      <p fsItemDescription>{{ shifts(who) }} shifts so far</p>
                    </div>
                    <div fsItemActions>
                      <button
                        fsButton
                        size="sm"
                        (press)="onPress(day, who)"
                        [attr.aria-label]="'Plan ' + who + ' on ' + day"
                      >
                        Plan
                      </button>
                    </div>
                  </div>
                </li>
              }
            </ul>
          } @else {
            <p fsText tone="muted">Nobody has to be asked.</p>
          }
          @if (plan() !== FIRST) {
            <div fsStack direction="row">
              <button fsButton variant="ghost" (press)="plan.set(FIRST)">
                Start again
              </button>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class ShiftCoverage {
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly series = series;
  protected readonly tooltip = tooltip;
  protected readonly NEED = NEED;
  protected readonly ALL = ALL;
  protected readonly FIRST = FIRST;
  protected readonly plan = signal(FIRST);
  protected readonly rows = computed(() =>
    DAYS.map((day): Row => ({ day, have: this.plan()[day].length, need: NEED[day] }))
  );
  protected readonly gaps = computed(() =>
    DAYS.filter((day) => this.plan()[day].length < NEED[day])
  );
  protected readonly shifts = (who: string) =>
    DAYS.filter((day) => this.plan()[day].includes(who)).length;
  protected readonly onPress = (
    day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun',
    who: string
  ) => {
    this.plan.set({ ...this.plan(), [day]: [...this.plan()[day], who] });
  };
}
