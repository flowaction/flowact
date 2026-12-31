import { Component } from '@angular/core';
import { TimelineView } from '@flowact/angular';
import { createStore } from '@flowact/data';
import {
  at,
  calendar,
  lanes,
  type Person,
  type Task,
  times,
  titleOf,
  wall,
} from './plan.ts';

/** `[what, first day of January, days, who]` */
const WORK = [
  ['Site walk', 18, 1, 'hana'],
  ['Frames, west', 18, 2, 'ola'],
  ['Glass, bay 1', 19, 2, 'kenji'],
  ['Pipes', 18, 3, 'ruth'],
  ['Frames, east', 20, 2, 'ola'],
  ['Cables', 20, 1, 'ines'],
  ['Glass, bay 2', 21, 2, 'kenji'],
  ['Pump test', 21, 1, 'ruth'],
  ['Handover', 22, 1, 'hana'],
  ['Tidy up', 22, 1],
] as const;
const RECORDS = WORK.map(([name, day, days, who], i): Task => ({
  id: `s${i}`,
  name,
  kind: 'task',
  start: at(1, day, 0),
  end: at(1, day + days, 0),
  who: who ? [{ resource: who }] : [],
}));
const NOW = wall(at(1, 19, 10));
const now = () => NOW;
const TEXT = { lane: 'Person', none: 'Nobody yet' };

/** The week of a team, a row for each person. Drag work to another day or another person. */
@Component({
  selector: 'app-team-calendar',
  imports: [TimelineView],
  template: `
    <div style="height: 300px">
      <fs-timeline-view
        [store]="store"
        [fields]="times"
        [title]="titleOf"
        [lanes]="lanes"
        [calendar]="calendar"
        [hideNonWorking]="true"
        [undated]="false"
        preset="week"
        [date]="NOW"
        [now]="now"
        zone="UTC"
        locale="en-US"
        [messages]="TEXT"
        label="Work of the team"
      />
    </div>
  `,
})
export class TeamCalendar {
  protected readonly times = times;
  protected readonly titleOf = titleOf;
  protected readonly lanes = lanes;
  protected readonly calendar = calendar;
  protected readonly NOW = NOW;
  protected readonly now = now;
  protected readonly TEXT = TEXT;
  protected readonly store = createStore<Task>({
    getId: (one) => one.id,
    historyLimit: 50,
    records: RECORDS,
  });
}
