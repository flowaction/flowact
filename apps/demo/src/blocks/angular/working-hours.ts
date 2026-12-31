import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  DatePicker,
  Heading,
  Stack,
  Switch,
  Tag,
  Text,
  TimePicker,
} from '@flowact/ui-angular';

const FIRST = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
].map((day, i) => ({ day, on: i < 5, from: '08:00', to: i === 4 ? '15:00' : '17:00' }));
const hour = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3)) / 60;
const dayText = (day: string) =>
  new Date(day).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });

/** When a team works: a switch and hours for each day, the hours of the week, and days nobody works. */
@Component({
  selector: 'app-working-hours',
  imports: [Badge, DatePicker, Heading, Stack, Switch, Tag, Text, TimePicker],
  template: `
    <div fsStack [gap]="5" style="max-inline-size: 620px; margin-inline: auto">
      <div fsStack direction="row" [gap]="2" align="center" justify="between">
        <h3 fsHeading [size]="3">Working hours</h3>
        <span fsBadge role="status">{{ total() }} hours a week</span>
      </div>
      <ul fsStack [gap]="3" style="margin: 0; padding: 0; list-style: none">
        @for (row of week(); track row.day) {
          <li
            fsStack
            direction="row"
            [gap]="3"
            align="center"
            wrap
            style="min-block-size: 36px"
          >
            <div style="inline-size: 130px">
              <fs-switch
                [label]="row.day"
                [checked]="row.on"
                (checkedChange)="change(row.day, { on: $event })"
              />
            </div>
            @if (row.on) {
              <div fsStack direction="row" [gap]="2" align="center">
                <fs-time-picker
                  size="sm"
                  [step]="30"
                  [hourCycle]="24"
                  [clearable]="false"
                  [value]="row.from"
                  (valueChange)="$event && change(row.day, { from: $event })"
                  [aria]="{ 'aria-label': '' + row.day + ', from' }"
                />
                <p fsText tone="muted">to</p>
                <fs-time-picker
                  size="sm"
                  [step]="30"
                  [hourCycle]="24"
                  [clearable]="false"
                  [value]="row.to"
                  (valueChange)="$event && change(row.day, { to: $event })"
                  [aria]="{ 'aria-label': '' + row.day + ', to' }"
                />
              </div>
              @if (row.to <= row.from) {
                <span fsBadge size="sm" tone="danger">Ends before it starts</span>
              }
            } @else {
              <p fsText tone="muted">Nobody works</p>
            }
          </li>
        }
      </ul>
      <div fsStack [gap]="2">
        <h3 fsHeading [size]="4">Days off</h3>
        <div fsStack direction="row" [gap]="2" align="center" wrap>
          @for (day of off(); track day) {
            <fs-tag
              [label]="dayText(day)"
              removable
              (remove)="off.set(off().filter((one) => one !== day))"
            />
          }
          <fs-date-picker
            size="sm"
            [value]="null"
            (valueChange)="addADay($any($event))"
            [aria]="{ 'aria-label': 'Add a day off' }"
          />
        </div>
      </div>
    </div>
  `,
})
export class WorkingHours {
  protected readonly dayText = dayText;
  protected readonly week = signal(FIRST);
  protected readonly off = signal<readonly string[]>(['2027-04-02']);
  protected readonly change = (day: string, next: Partial<(typeof FIRST)[number]>) => {
    this.week.set(
      this.week().map((one) => (one.day === day ? { ...one, ...next } : one))
    );
  };
  protected readonly total = computed(() =>
    this.week().reduce(
      (sum, one) => sum + (one.on ? Math.max(0, hour(one.to) - hour(one.from)) : 0),
      0
    )
  );
  protected readonly addADay = (day: string | null) => {
    if (day && !this.off().includes(day)) this.off.set([...this.off(), day].sort());
  };
}
