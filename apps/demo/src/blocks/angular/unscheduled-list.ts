import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Badge, Stack, Text } from '@flowact/ui-angular';
import { TimelineView } from '@flowact/angular';
import {
  calendar,
  DAY,
  isTask,
  lanes,
  makePlan,
  type Person,
  START,
  type Task,
  times,
  titleOf,
  wall,
} from './plan.ts';

const WAITING: readonly Task[] = [
  'Paint the door',
  'Fit the gutters',
  'Lay the path',
  'Move the benches',
].map((name, i) => ({
  id: `later-${i}`,
  name,
  kind: 'task',
  duration: (1 + (i % 3)) * DAY,
}));
const length = (one: Task) => one.duration ?? DAY;
const TEXT = { lane: 'Person', none: 'Nobody yet' };

/** Work without a date waits in a list. Drag it onto a person and a day. */
@Component({
  selector: 'app-unscheduled-list',
  imports: [Badge, Stack, Text, TimelineView],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="2" align="center">
        <span fsBadge [tone]="left() ? 'warning' : 'success'">
          {{ left() ? '' + left() + ' without a date' : 'All planned' }}
        </span>
        <p fsText tone="muted" size="sm">
          Drag one onto the plan, or open it with F2 and give it a day.
        </p>
      </div>
      <div style="height: 300px">
        <fs-timeline-view
          [store]="store"
          [fields]="times"
          [title]="titleOf"
          [filter]="isTask"
          [lanes]="lanes"
          [calendar]="calendar"
          [hideNonWorking]="true"
          [defaultDuration]="length"
          [toolbar]="false"
          preset="month"
          [date]="dateOf"
          zone="UTC"
          locale="en-US"
          [messages]="TEXT"
          label="Work by person"
        />
      </div>
    </div>
  `,
})
export class UnscheduledList {
  protected readonly times = times;
  protected readonly titleOf = titleOf;
  protected readonly isTask = isTask;
  protected readonly lanes = lanes;
  protected readonly calendar = calendar;
  protected readonly length = length;
  protected readonly TEXT = TEXT;
  private readonly made = makePlan(WAITING);
  protected readonly store = this.made.store;
  private readonly version = signal(0);
  protected readonly left = computed(
    () =>
      this.live()
        .ids()
        .filter((id) => this.live().get(id)!.start === undefined).length
  );
  // The store as it is now: what reads it here is drawn again when it changes.
  protected readonly live = () => (this.version(), this.store);
  protected readonly dateOf = wall(START);

  constructor() {
    inject(DestroyRef).onDestroy(
      this.store.subscribe(() => this.version.update((now) => now + 1))
    );
  }
}
