import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  EventTimeline,
  EventTimelineContent,
  EventTimelineDescription,
  EventTimelineItem,
  EventTimelineMarker,
  EventTimelineTime,
  EventTimelineTitle,
  Progress,
  Stack,
  Switch,
} from '@flowact/ui-angular';

const TODAY = Date.UTC(2027, 0, 19);
const DATES = [
  { name: 'Survey signed', day: '2027-01-13', done: 100 },
  { name: 'Old frames out', day: '2027-01-20', done: 60 },
  { name: 'Roof is closed', day: '2027-01-28', done: 10 },
  { name: 'Hand over', day: '2027-02-05', done: 0 },
];
const text = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});

/** The dates that matter, how far they are, and whether the work before them is on time. */
@Component({
  selector: 'app-milestone-list',
  imports: [
    Badge,
    EventTimeline,
    EventTimelineContent,
    EventTimelineDescription,
    EventTimelineItem,
    EventTimelineMarker,
    EventTimelineTime,
    EventTimelineTitle,
    Progress,
    Stack,
    Switch,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 560px; margin-inline: auto">
      <fs-switch label="Show the ones we reached" [(checked)]="all" />
      <ol fsEventTimeline aria-label="Milestones">
        @for (row of rows(); track row.name) {
          @let days = daysOf(row.day);
          @let tone = row.done === 100 ? 'success' : days < 3 ? 'warning' : 'info';
          <li fsEventTimelineItem [tone]="tone">
            <span fsEventTimelineMarker></span>
            <div fsEventTimelineContent>
              <div fsEventTimelineTitle>
                <div fsStack direction="row" [gap]="2" align="center" wrap>
                  {{ row.name }}
                  <span fsBadge size="sm" [tone]="tone">
                    {{
                      row.done === 100
                        ? 'Reached'
                        : days === 1
                          ? 'Tomorrow'
                          : 'In ' + days + ' days'
                    }}
                  </span>
                </div>
              </div>
              <time fsEventTimelineTime [attr.datetime]="row.day">
                {{ text(row.day) }}
              </time>
              @if (row.done < 100) {
                <div fsEventTimelineDescription>
                  <fs-progress
                    label="Work before {{ row.name }}"
                    hideLabel
                    [value]="row.done"
                    size="sm"
                  />
                </div>
              }
            </div>
          </li>
        }
      </ol>
    </div>
  `,
})
export class MilestoneList {
  protected readonly all = signal(true);
  protected readonly rows = computed(() =>
    DATES.filter(({ done }) => this.all() || done < 100)
  );
  protected readonly daysOf = (day: string) =>
    Math.round((Date.parse(day) - TODAY) / 86_400_000);
  protected readonly text = (day: string) => text.format(Date.parse(day));
}
