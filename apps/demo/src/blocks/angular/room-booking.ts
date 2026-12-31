import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  DatePicker,
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
  NumberInput,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';

const ROOMS = [
  { name: 'Garden', seats: 4, busy: [9, 10, 14] },
  { name: 'Harbor', seats: 8, busy: [9, 11, 13, 15] },
  { name: 'Library', seats: 14, busy: [10, 11, 12] },
];
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16];
const text = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

/** Choose a day and how many you are, then a room and a time that is still free. */
@Component({
  selector: 'app-room-booking',
  imports: [
    Badge,
    Button,
    DatePicker,
    Item,
    ItemContent,
    ItemDescription,
    ItemTitle,
    NumberInput,
    Stack,
    Text,
  ],
  template: `
    <div fsStack [gap]="4">
      <div fsStack direction="row" [gap]="3" align="center" wrap>
        <fs-date-picker
          min="2027-01-20"
          [clearable]="false"
          [value]="day()"
          (valueChange)="onChange($any($event))"
          [aria]="{ 'aria-label': 'Day' }"
        />
        <div style="inline-size: 150px">
          <fs-number-input
            [min]="1"
            [max]="14"
            suffix="people"
            [value]="people()"
            (valueChange)="people.set($event ?? 1); pick.set(undefined)"
            [aria]="{ 'aria-label': 'People' }"
          />
        </div>
      </div>
      @for (row of ROOMS; track row.name) {
        @let small = row.seats < people();
        <div fsItem variant="outline" style="flex-wrap: wrap">
          <div fsItemContent style="flex: 1 1 130px">
            <div fsItemTitle>{{ row.name }}</div>
            <p fsItemDescription>{{ row.seats }} seats</p>
          </div>
          @if (small) {
            <span fsBadge tone="warning">Too small</span>
          } @else {
            <div
              fsStack
              role="group"
              [attr.aria-label]="'Times in ' + row.name"
              direction="row"
              [gap]="1"
              wrap
            >
              @for (hour of HOURS.map(text); track hour; let i = $index) {
                @let on = pick()?.room === row.name && pick()!.hour === hour;
                <button
                  fsButton
                  size="sm"
                  [variant]="on ? 'primary' : 'outline'"
                  [attr.aria-pressed]="on"
                  [disabled]="
                    row.busy.includes(9 + ((i + shift()) % 8)) ||
                    mine().includes(key(row.name, hour))
                  "
                  (press)="pick.set({ room: row.name, hour })"
                >
                  {{ hour }}
                </button>
              }
            </div>
          }
        </div>
      }
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <p fsText tone="muted" role="status">
          {{
            pick()
              ? '' + pick()!.room + ', ' + pick()!.hour + ', one hour'
              : 'Pick a time that is free.'
          }}
        </p>
        <button fsButton variant="primary" [disabled]="!pick()" (press)="book()">
          Book
        </button>
      </div>
    </div>
  `,
})
export class RoomBooking {
  protected readonly ROOMS = ROOMS;
  protected readonly HOURS = HOURS;
  protected readonly text = text;
  protected readonly day = signal('2027-01-20');
  protected readonly people = signal(5);
  protected readonly mine = signal<readonly string[]>([]);
  protected readonly pick = signal<{ room: string; hour: string } | undefined>(
    undefined
  );
  protected readonly key = (room: string, hour: string) =>
    `${this.day()} ${room} ${hour}`;
  // Another day has other meetings.
  protected readonly shift = computed(() => Number(this.day().slice(-2)) % 4);
  protected readonly onChange = (next: string | null) => {
    if (next) {
      this.day.set(next);
      this.pick.set(undefined);
    }
  };
  protected readonly book = () => {
    const pickBefore = this.pick();
    this.mine.set([...this.mine(), this.key(pickBefore!.room, pickBefore!.hour)]);
    this.pick.set(undefined);
    toast.success(`${pickBefore!.room} is yours at ${pickBefore!.hour}`);
  };
}
