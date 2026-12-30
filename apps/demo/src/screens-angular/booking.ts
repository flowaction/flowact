/** Book a room: a day, the times still free on it, a form, and the week's calendar the booking lands in. */
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Scheduler } from '@flowact/angular';
import { Button, DatePicker, Empty, EmptyTitle, Field, FieldGroup, Form, type FormValues, Heading, Input, toast, ToggleGroup } from '@flowact/ui-angular';
import { at, book, FIRST, freeTimes, HOURS, store, title, weekend, writer } from '../screens/booking-data.ts';
import { eventFields } from '../screens/events.ts';

@Component({
  selector: 'main[demoBooking]',
  imports: [Button, DatePicker, Empty, EmptyTitle, Field, FieldGroup, Form, Heading, Input, Scheduler, ToggleGroup],
  template: `
    <ng-content />
    <h1 fsHeading [size]="1">Book the meeting room</h1>
    <div class="screen-split">
      <form fsForm [onSubmit]="submit">
        <div fsFieldGroup>
          <fs-field label="Day"><fs-date-picker [value]="date()" (valueChange)="pick($event)" [min]="first" [isDateDisabled]="weekend" /></fs-field>
          @if (times().length) {
            <fs-toggle-group label="Free times" class="screen-times" [items]="times()" [(value)]="chosen" [spacing]="2" variant="outline" />
          } @else {
            <div fsEmpty><div fsEmptyTitle>No time is free on this day</div></div>
          }
          <fs-field label="What for" name="title" required><input fsInput /></fs-field>
          <button fsButton type="submit" variant="primary" [disabled]="!chosen().length">Book</button>
        </div>
      </form>
      <div class="screen-fill">
        <fs-scheduler [store]="store" [fields]="fields" [writer]="writer" [title]="title" [hours]="hours" [views]="['day', 'week']" view="week" [hiddenWeekdays]="['SA', 'SU']" [date]="shown()" locale="en-US" label="Meeting room" />
      </div>
    </div>
  `,
})
export class Booking {
  readonly store = store;
  readonly fields = eventFields;
  readonly writer = writer;
  readonly title = title;
  readonly hours = HOURS;
  readonly first = FIRST;
  readonly weekend = weekend;
  readonly date = signal<string | null>(FIRST);
  readonly shown = computed(() => at(this.date() ?? FIRST, 0));
  /** The hour, or nothing. */
  readonly chosen = signal<string[]>([]);
  private readonly version = signal(store.version);
  readonly times = computed(() => (this.version(), freeTimes(this.date())));

  constructor() {
    inject(DestroyRef).onDestroy(store.subscribe(() => this.version.set(store.version)));
  }

  /** The event is typed for a picker with `range` as well, so a string is asked for. */
  pick(next: unknown): void {
    this.date.set(typeof next === 'string' ? next : null);
    this.chosen.set([]);
  }

  readonly submit = ({ title }: FormValues) => {
    const [date, [hour]] = [this.date(), this.chosen()];
    if (!date || !hour) return;
    book(String(title), date, Number(hour));
    this.chosen.set([]);
    toast.success('Room booked');
  };
}
