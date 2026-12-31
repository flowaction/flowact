import { Component, computed, signal } from '@angular/core';
import {
  Button,
  ButtonGroup,
  DatePicker,
  Heading,
  Stack,
  ToggleGroup,
} from '@flowact/ui-angular';
import { Scheduler } from '@flowact/angular';
import type { EventWriter } from '@flowact/scheduler';
import { at, isTask, makePlan, type Task, times, titleOf, wall } from './plan.ts';

const TODAY = '2027-01-19';
const DAY = 86_400_000;
const VIEWS = ['week', 'month'] as const;
const NAMES = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];
const now = () => wall(at(1, 19, 10));
const writer: EventWriter<Task> = {
  newId: () => crypto.randomUUID(),
  write: (task, { title }) => (title ? { ...task, name: title } : task),
};
const text = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Steps through the weeks, jumps to a day, and comes back to today. */
@Component({
  selector: 'app-date-navigator',
  imports: [Button, ButtonGroup, DatePicker, Heading, Scheduler, Stack, ToggleGroup],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <div fsStack direction="row" [gap]="2" align="center">
          <div fsButtonGroup aria-label="Step">
            <button
              fsButton
              variant="outline"
              label="Previous {{ view() }}"
              (press)="step(-1)"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <button fsButton (press)="day.set(TODAY)">Today</button>
            <button
              fsButton
              variant="outline"
              label="Next {{ view() }}"
              (press)="step(1)"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
          <h3 fsHeading [size]="3" aria-live="polite">{{ text() }}</h3>
        </div>
        <div fsStack direction="row" [gap]="2" align="center">
          <fs-date-picker
            [value]="day()"
            [clearable]="false"
            (valueChange)="goToA($any($event))"
            [aria]="{ 'aria-label': 'Go to a day' }"
          />
          <fs-toggle-group
            label="Length"
            [items]="NAMES"
            [value]="[view()]"
            (valueChange)="length($event)"
            variant="segmented"
            [emptiable]="false"
          />
        </div>
      </div>
      <div style="height: 420px">
        <fs-scheduler
          [store]="store"
          [fields]="times"
          [writer]="writer"
          [title]="titleOf"
          [filter]="isTask"
          [views]="VIEWS"
          [view]="view()"
          [date]="dateOf()"
          [toolbar]="false"
          [now]="now"
          zone="UTC"
          locale="en-US"
          label="Work of the month"
        />
      </div>
    </div>
  `,
})
export class DateNavigator {
  protected readonly TODAY = TODAY;
  protected readonly NAMES = NAMES;
  protected readonly times = times;
  protected readonly writer = writer;
  protected readonly titleOf = titleOf;
  protected readonly isTask = isTask;
  protected readonly VIEWS = VIEWS;
  protected readonly now = now;
  private readonly made = makePlan();
  protected readonly store = this.made.store;
  protected readonly day = signal(TODAY);
  protected readonly view = signal<(typeof VIEWS)[number]>('month');
  protected readonly step = (by: number) => {
    const next = new Date(`${this.day()}T00:00Z`);
    if (this.view() === 'week') next.setUTCDate(next.getUTCDate() + by * 7);
    else next.setUTCMonth(next.getUTCMonth() + by, 1);
    this.day.set(next.toISOString().slice(0, 10));
  };
  protected readonly text = computed(() => text.format(Date.parse(this.day())));
  protected readonly goToA = (next: string | null) => {
    if (next) this.day.set(next);
  };
  protected readonly length = ([next]: string[]) => {
    if (next) this.view.set(next as 'month' | 'week');
  };
  protected readonly dateOf = computed(
    () => (Math.floor(Date.parse(this.day()) / DAY) * DAY) as never
  );
}
