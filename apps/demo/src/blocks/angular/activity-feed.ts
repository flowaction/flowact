import { Component, computed, signal } from '@angular/core';
import {
  Button,
  EventTimeline,
  EventTimelineContent,
  EventTimelineDescription,
  EventTimelineItem,
  EventTimelineMarker,
  EventTimelineTime,
  EventTimelineTitle,
  Stack,
  Text,
  ToggleGroup,
} from '@flowact/ui-angular';

const KINDS = [
  { value: 'all', label: 'All' },
  { value: 'change', label: 'Changes' },
  { value: 'file', label: 'Files' },
];
const EVENTS = [
  {
    kind: 'change',
    title: 'Kenji moved the end to January 28',
    time: '2027-01-20T14:10',
    said: 'It was January 26.',
    tone: 'warning',
  },
  {
    kind: 'file',
    title: 'Hana added Offer Porto.pdf',
    time: '2027-01-19T09:32',
    said: '240 KB',
  },
  {
    kind: 'change',
    title: 'Ola finished Remove old frames',
    time: '2027-01-18T16:45',
    said: 'Two days early.',
    tone: 'success',
  },
  {
    kind: 'change',
    title: 'Hana gave the task to Kenji',
    time: '2027-01-15T11:20',
    said: 'Half of each day.',
  },
  {
    kind: 'file',
    title: 'Ruth added Heating.pdf',
    time: '2027-01-14T08:05',
    said: '960 KB',
  },
  {
    kind: 'change',
    title: 'Hana made the task',
    time: '2027-01-11T09:00',
    said: 'Six days, from January 21.',
  },
] as const;
const text = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'UTC',
});

/** What happened to a record, newest first, by kind, and older ones on demand. */
@Component({
  selector: 'app-activity-feed',
  imports: [
    Button,
    EventTimeline,
    EventTimelineContent,
    EventTimelineDescription,
    EventTimelineItem,
    EventTimelineMarker,
    EventTimelineTime,
    EventTimelineTitle,
    Stack,
    Text,
    ToggleGroup,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 620px; margin-inline: auto">
      <fs-toggle-group
        label="Kind"
        [items]="KINDS"
        [value]="[kind()]"
        (valueChange)="onChange($event)"
        variant="segmented"
        [emptiable]="false"
        style="align-self: start"
      />
      <ol fsEventTimeline aria-label="Activity">
        @for (one of all().slice(0, many()); track one.time) {
          <li fsEventTimelineItem [tone]="'tone' in one ? one.tone : undefined">
            <span fsEventTimelineMarker></span>
            <div fsEventTimelineContent>
              <div fsEventTimelineTitle>{{ one.title }}</div>
              <time fsEventTimelineTime [attr.datetime]="one.time">
                {{ text(one) }}
              </time>
              <p fsEventTimelineDescription>{{ one.said }}</p>
            </div>
          </li>
        }
      </ol>
      @if (all().length > many()) {
        <button fsButton (press)="many.set(many() + 3)">
          Show {{ shown() }} older
        </button>
      } @else {
        <p fsText tone="muted" size="sm">That is everything.</p>
      }
    </div>
  `,
})
export class ActivityFeed {
  protected readonly KINDS = KINDS;
  protected readonly kind = signal('all');
  protected readonly many = signal(3);
  protected readonly all = computed(() =>
    EVENTS.filter((one) => this.kind() === 'all' || one.kind === this.kind())
  );
  protected readonly onChange = ([next]: string[]) => {
    if (next) {
      this.kind.set(next);
      this.many.set(3);
    }
  };
  protected readonly text = (
    one:
      | {
          readonly kind: 'change';
          readonly title: 'Kenji moved the end to January 28';
          readonly time: '2027-01-20T14:10';
          readonly said: 'It was January 26.';
          readonly tone: 'warning';
        }
      | {
          readonly kind: 'file';
          readonly title: 'Hana added Offer Porto.pdf';
          readonly time: '2027-01-19T09:32';
          readonly said: '240 KB';
        }
      | {
          readonly kind: 'change';
          readonly title: 'Ola finished Remove old frames';
          readonly time: '2027-01-18T16:45';
          readonly said: 'Two days early.';
          readonly tone: 'success';
        }
      | {
          readonly kind: 'change';
          readonly title: 'Hana gave the task to Kenji';
          readonly time: '2027-01-15T11:20';
          readonly said: 'Half of each day.';
        }
      | {
          readonly kind: 'file';
          readonly title: 'Ruth added Heating.pdf';
          readonly time: '2027-01-14T08:05';
          readonly said: '960 KB';
        }
      | {
          readonly kind: 'change';
          readonly title: 'Hana made the task';
          readonly time: '2027-01-11T09:00';
          readonly said: 'Six days, from January 21.';
        }
  ) => text.format(Date.parse(`${one.time}Z`));
  protected readonly shown = computed(() =>
    Math.min(3, this.all().length - this.many())
  );
}
