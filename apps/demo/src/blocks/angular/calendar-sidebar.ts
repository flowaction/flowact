import { Component, computed, signal } from '@angular/core';
import { Calendar, CheckboxGroup, Column, Columns, Stack } from '@flowact/ui-angular';
import { Scheduler } from '@flowact/angular';
import type { EventWriter } from '@flowact/scheduler';
import {
  at,
  isTask,
  makePlan,
  PEOPLE,
  type Task,
  times,
  titleOf,
  wall,
} from './plan.ts';

const VIEWS = ['month', 'agenda'] as const;
const now = () => wall(at(1, 19, 10));
const writer: EventWriter<Task> = {
  newId: () => crypto.randomUUID(),
  write: (task, { title }) => (title ? { ...task, name: title } : task),
};
const WHO = PEOPLE.map((one) => ({ value: one.id, label: one.name }));

/** A small calendar and a list of people beside the large one. Both narrow what it shows. */
@Component({
  selector: 'app-calendar-sidebar',
  imports: [Calendar, CheckboxGroup, Column, Columns, Scheduler, Stack],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 4 }" [gap]="6">
      <div fsColumn>
        <div fsStack [gap]="5">
          <fs-calendar [(value)]="day" [aria]="{ 'aria-label': 'Go to a day' }" />
          <fs-checkbox-group label="People" [items]="WHO" [(value)]="who" selectAll />
        </div>
      </div>
      <div fsColumn [span]="{ base: 1, md: 3 }">
        <div style="height: 520px">
          <fs-scheduler
            [store]="store"
            [fields]="times"
            [writer]="writer"
            [title]="titleOf"
            [filter]="shown()"
            [views]="VIEWS"
            view="month"
            [date]="dateOf()"
            [now]="now"
            zone="UTC"
            locale="en-US"
            label="Calendar"
          />
        </div>
      </div>
    </div>
  `,
})
export class CalendarSidebar {
  protected readonly WHO = WHO;
  protected readonly times = times;
  protected readonly writer = writer;
  protected readonly titleOf = titleOf;
  protected readonly VIEWS = VIEWS;
  protected readonly now = now;
  private readonly made = makePlan();
  protected readonly store = this.made.store;
  protected readonly day = signal<string | null>('2027-01-19');
  protected readonly who = signal<readonly string[]>(WHO.map(({ value }) => value));
  protected readonly shown = computed(() => {
    const seen = new Set(this.who());
    return (task: Task) => isTask(task) && seen.has(String(task.who?.[0]?.resource));
  });
  protected readonly dateOf = computed(
    () => Date.parse(this.day() ?? '2027-01-19') as never
  );
}
