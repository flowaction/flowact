import { Component, computed, signal } from '@angular/core';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Calendar,
  Column,
  Columns,
  Field,
  Form,
  Heading,
  Input,
  Stack,
  Text,
  type FormValues,
} from '@flowact/ui-angular';

const TIMES = ['09:00', '09:45', '10:30', '11:15', '13:00', '13:45', '14:30', '15:15'];
const text = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});
const full = (day: string) =>
  new Date(day).getUTCDay() % 6 === 0 || Number(day.slice(-2)) % 9 === 0;
const freeOn = (day: string) =>
  TIMES.filter((_, i) => (i * 5 + Number(day.slice(-2))) % 3 !== 0);

/** A day on the calendar, then a time that is free, then your name. Days without a free time cannot be chosen. */
@Component({
  selector: 'app-time-slots',
  imports: [
    Alert,
    AlertDescription,
    AlertTitle,
    Button,
    Calendar,
    Column,
    Columns,
    Field,
    Form,
    Heading,
    Input,
    Stack,
    Text,
  ],
  template: `
    @if (booked()) {
      <div fsAlert tone="success" style="max-inline-size: 520px; margin-inline: auto">
        <div fsAlertTitle>See you on {{ text() }} at {{ time() }}</div>
        <div fsAlertDescription>
          <div fsStack [gap]="2">
            <span>A message goes to {{ booked()! }}.</span>
            <div fsStack direction="row">
              <button
                fsButton
                size="sm"
                (press)="booked.set(undefined); time.set(undefined)"
              >
                Choose another time
              </button>
            </div>
          </div>
        </div>
      </div>
    } @else {
      <div
        fsColumns
        [columns]="{ base: 1, md: 2 }"
        [gap]="6"
        style="max-inline-size: 720px; margin-inline: auto"
      >
        <div fsColumn>
          <fs-calendar
            min="2027-01-19"
            max="2027-02-28"
            [isDateDisabled]="full"
            [value]="day()"
            (valueChange)="onChange($any($event))"
            [aria]="{ 'aria-label': 'Day' }"
          />
        </div>
        <div fsColumn>
          <div fsStack [gap]="4">
            <h3 fsHeading [size]="4">{{ text() }}</h3>
            <div fsStack role="group" aria-label="Time" direction="row" [gap]="2" wrap>
              @for (one of freeOn(day()); track one) {
                <button
                  fsButton
                  [variant]="one === time() ? 'primary' : 'outline'"
                  [attr.aria-pressed]="one === time()"
                  (press)="time.set(one)"
                >
                  {{ one }}
                </button>
              }
            </div>
            @if (time()) {
              <form fsForm [onSubmit]="submit">
                <div fsStack [gap]="3">
                  <fs-field label="Your email" name="mail" required>
                    <input fsInput type="email" autocomplete="email" />
                  </fs-field>
                  <button fsButton type="submit" variant="primary">
                    Book {{ time()! }}
                  </button>
                </div>
              </form>
            } @else {
              <p fsText tone="muted">A visit takes 45 minutes.</p>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class TimeSlots {
  protected readonly full = full;
  protected readonly freeOn = freeOn;
  protected readonly day = signal('2027-01-20');
  protected readonly time = signal<string | undefined>(undefined);
  protected readonly booked = signal<string | undefined>(undefined);
  protected readonly text = computed(() => text.format(Date.parse(this.day())));
  protected readonly onChange = (next: string | null) => {
    if (next) {
      this.day.set(next);
      this.time.set(undefined);
    }
  };
  protected readonly submit = ({ mail }: FormValues) => {
    this.booked.set(String(mail));
  };
}
