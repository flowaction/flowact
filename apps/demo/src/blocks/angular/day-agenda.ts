import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Empty,
  EmptyActions,
  EmptyTitle,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Marker,
  Stack,
  Text,
  ToggleGroup,
} from '@flowact/ui-angular';

interface Entry {
  readonly id: number;
  readonly from: number;
  readonly to: number;
  readonly name: string;
  readonly where: string;
}
const DAYS: readonly {
  readonly value: string;
  readonly label: string;
  readonly list: readonly Entry[];
}[] = [
  {
    value: 'mon',
    label: 'Mon 18',
    list: [
      { id: 1, from: 480, to: 540, name: 'Site walk', where: 'Greenhouse' },
      { id: 2, from: 540, to: 720, name: 'Remove old frames', where: 'West side' },
      { id: 3, from: 840, to: 900, name: 'Call with Porto Glass', where: 'Phone' },
    ],
  },
  {
    value: 'tue',
    label: 'Tue 19',
    list: [
      { id: 4, from: 510, to: 570, name: 'Glass arrives', where: 'Gate' },
      { id: 5, from: 600, to: 660, name: 'Look at the pump', where: 'Cellar' },
      { id: 6, from: 660, to: 720, name: 'Plan the lights', where: 'Office' },
      { id: 7, from: 870, to: 960, name: 'Show Clara the door', where: 'Workshop' },
    ],
  },
  { value: 'wed', label: 'Wed 20', list: [] },
];
const NOW = 630;
const clock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const long = (minutes: number) =>
  minutes < 60
    ? `${minutes} minutes`
    : `${minutes / 60} ${minutes === 60 ? 'hour' : 'hours'}`;

/** One day as a list: what comes next, what is over, and the free time between. */
@Component({
  selector: 'app-day-agenda',
  imports: [
    Badge,
    Button,
    Empty,
    EmptyActions,
    EmptyTitle,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Marker,
    Stack,
    Text,
    ToggleGroup,
  ],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 560px; margin-inline: auto">
      <fs-toggle-group
        label="Day"
        [items]="dayItems"
        [value]="[day()]"
        (valueChange)="onChange($event)"
        variant="segmented"
        [emptiable]="false"
        style="align-self: start"
      />
      @if (list().length) {
        <ul fsItemList>
          @for (one of list(); track one.id; let i = $index) {
            @let free = i ? one.from - list()[i - 1]!.to : 0;
            @let over = day() === 'mon' || (day() === 'tue' && one.to <= NOW);
            @let now = day() === 'tue' && one.from <= NOW && one.to > NOW;
            @if (free > 0) {
              <li>
                <div fsMarker>{{ long(free) }} free</div>
              </li>
            }
            <li>
              <div fsItem size="sm" [variant]="now ? 'outline' : 'plain'">
                <p fsText size="sm" tone="muted" style="inline-size: 90px">
                  {{ clock(one.from) }} to {{ clock(one.to) }}
                </p>
                <div fsItemContent>
                  <div
                    fsItemTitle
                    [style.text-decoration]="over ? 'line-through' : null"
                  >
                    {{ one.name }}
                  </div>
                  <p fsItemDescription>{{ one.where }}</p>
                </div>
                @if (now || over) {
                  <div fsItemActions>
                    <span fsBadge size="sm" [tone]="now ? 'primary' : 'success'">
                      {{ now ? 'Now' : 'Over' }}
                    </span>
                  </div>
                }
              </div>
            </li>
          }
        </ul>
      } @else {
        <div fsEmpty>
          <div fsEmptyTitle>Nothing on this day</div>
          <div fsEmptyActions>
            <button fsButton (press)="day.set('tue')">Back to today</button>
          </div>
        </div>
      }
    </div>
  `,
})
export class DayAgenda {
  protected readonly NOW = NOW;
  protected readonly long = long;
  protected readonly clock = clock;
  protected readonly day = signal('tue');
  protected readonly list = computed(
    () => DAYS.find((one) => one.value === this.day())!.list
  );
  protected readonly dayItems = DAYS.map(({ value, label }) => ({ value, label }));
  protected readonly onChange = ([next]: string[]) => {
    if (next) this.day.set(next);
  };
}
