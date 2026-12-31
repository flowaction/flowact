import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DatePicker,
  NativeSelect,
  NumberInput,
  RadioGroup,
  Separator,
  Stack,
  Tag,
  Text,
} from '@flowact/ui-angular';

const UNITS = [
  { value: 'day', label: 'days' },
  { value: 'week', label: 'weeks' },
];
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => ({
  value: String(i + 1),
  label,
}));
const ENDS = [
  { value: 'never', label: 'Never' },
  { value: 'day', label: 'On a day' },
];
const FIRST = Date.UTC(2027, 0, 18),
  DAY = 86_400_000;
const text = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
/** The first `count` days of the rule, from Monday, January 18. */
function next(
  every: number,
  unit: string,
  days: readonly string[],
  until: string | null,
  count = 5
) {
  const found: number[] = [];
  for (let i = 0; i < 1500 && found.length < count; i++) {
    const at = FIRST + i * DAY;
    if (until && at > Date.parse(until)) break;
    if (
      unit === 'day'
        ? i % every === 0
        : Math.floor(i / 7) % every === 0 && days.includes(String((i % 7) + 1))
    )
      found.push(at);
  }
  return found;
}

/** How often something comes back, in words you can check, with the next dates. */
@Component({
  selector: 'app-recurrence-rule',
  imports: [
    Badge,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    DatePicker,
    NativeSelect,
    NumberInput,
    RadioGroup,
    Separator,
    Stack,
    Tag,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 560px; margin-inline: auto">
      <div fsCardHeader><h3 fsCardTitle>Clean the filters</h3></div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <div fsStack direction="row" [gap]="2" align="center" wrap>
            <p fsText>Every</p>
            <div style="inline-size: 90px">
              <fs-number-input
                [min]="1"
                [max]="30"
                [(value)]="every"
                [aria]="{ 'aria-label': 'How many' }"
              />
            </div>
            <div style="inline-size: 120px">
              <fs-native-select
                [items]="UNITS"
                [(value)]="unit"
                [aria]="{ 'aria-label': 'Days or weeks' }"
              />
            </div>
          </div>
          @if (unit() === 'week') {
            <div
              fsStack
              role="group"
              aria-label="On these days"
              direction="row"
              [gap]="2"
              wrap
            >
              @for (row of WEEK; track row.value) {
                <fs-tag
                  [label]="row.label"
                  selectable
                  [selected]="days().includes(row.value)"
                  (selectedChange)="onChange(row.value, $event)"
                />
              }
            </div>
          }
          <fs-radio-group
            label="Ends"
            [items]="ENDS"
            [(value)]="ends"
            orientation="horizontal"
          />
          @if (ends() === 'day') {
            <fs-date-picker
              min="2027-01-18"
              [(value)]="until"
              [aria]="{ 'aria-label': 'Last day' }"
            />
          }
          <div fsSeparator></div>
          <div fsStack [gap]="2" role="status">
            <p fsText weight="medium">
              {{ dates().length ? 'The next ones' : 'It never happens. Choose a day.' }}
            </p>
            <div fsStack direction="row" [gap]="2" wrap>
              @for (at of dates(); track at) {
                <span fsBadge>{{ text.format(at) }}</span>
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class RecurrenceRule {
  protected readonly UNITS = UNITS;
  protected readonly WEEK = WEEK;
  protected readonly ENDS = ENDS;
  protected readonly text = text;
  protected readonly every = signal<number | null>(2);
  protected readonly unit = signal('week');
  protected readonly days = signal<readonly string[]>(['1', '4']);
  protected readonly ends = signal('never');
  protected readonly until = signal<string | null>('2027-02-28');
  protected readonly dates = computed(() =>
    next(
      this.every() || 1,
      this.unit(),
      this.days(),
      this.ends() === 'day' ? this.until() : null
    )
  );
  protected readonly onChange = (value: string, on: boolean) => {
    this.days.set(
      on ? [...this.days(), value] : this.days().filter((one) => one !== value)
    );
  };
}
