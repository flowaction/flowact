/** Who works on what: a row for each person, work dragged between them, and the filter and the week beside it. */
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Scheduler } from '@flowact/angular';
import type { EventFields } from '@flowact/scheduler';
import { Badge, Heading, Select, Stack } from '@flowact/ui-angular';
import { eventFields } from '../screens/events.ts';
import { calendar, create, MONDAY, openCount, rowsOf, store, TEAMS, title, writer, type Shift } from '../screens/people-data.ts';

@Component({
  selector: 'main[demoPeople]',
  imports: [Badge, Heading, Scheduler, Select, Stack],
  // `align` is bound, as a plain attribute stays on the element and the browser centers the text in it.
  template: `
    <ng-content />
    <div fsStack direction="row" justify="between" align="center" [gap]="4" wrap>
      <div fsStack direction="row" [gap]="3" align="center">
        <h1 fsHeading [size]="1">People</h1>
        <span fsBadge id="people-open" [tone]="open() ? 'warning' : 'success'">{{ open() ? open() + ' without a person' : 'All assigned' }}</span>
      </div>
      <fs-select aria-label="Team" [items]="teams" placeholder="Every team" clearable [(value)]="team" />
    </div>
    <div class="screen-fill">
      <fs-scheduler [store]="store" [fields]="fields" [writer]="writer" [title]="title" [create]="create" [calendar]="calendar" [resources]="resources()" [views]="['resource-day', 'resource-week']" view="resource-day" [date]="monday" locale="en-US" label="Work by person" />
    </div>
  `,
})
export class People {
  readonly store = store;
  /** Typed here, since a template cannot say `<Shift>` and would read the records as `Booked`. */
  readonly fields: EventFields<Shift> = eventFields;
  readonly writer = writer;
  readonly title = title;
  readonly create = create;
  readonly calendar = calendar;
  readonly monday = MONDAY;
  readonly teams = TEAMS;
  readonly team = signal<string | null>(null);
  readonly resources = computed(() => rowsOf(this.team()));
  private readonly version = signal(store.version);
  readonly open = computed(() => (this.version(), openCount()));

  constructor() {
    inject(DestroyRef).onDestroy(store.subscribe(() => this.version.set(store.version)));
  }
}
