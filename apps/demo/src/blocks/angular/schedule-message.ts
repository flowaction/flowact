import { Component, computed, signal } from '@angular/core';
import {
  Alert,
  AlertActions,
  AlertDescription,
  AlertTitle,
  Button,
  DateTimePicker,
  Field,
  Stack,
  Text,
  Textarea,
  toast,
} from '@flowact/ui-angular';

const TIMES = [
  { value: '2027-01-20T08:00', label: 'Tomorrow, 08:00' },
  { value: '2027-01-20T13:00', label: 'Tomorrow, 13:00' },
  { value: '2027-01-25T08:00', label: 'Monday, 08:00' },
];
const AHEAD = 9;
const text = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});
const there = (at: string) => text.format(Date.parse(`${at}:00Z`) + AHEAD * 3_600_000);

/** Write now, send later: a time that suits the other side, and a way to stop it. */
@Component({
  selector: 'app-schedule-message',
  imports: [
    Alert,
    AlertActions,
    AlertDescription,
    AlertTitle,
    Button,
    DateTimePicker,
    Field,
    Stack,
    Text,
    Textarea,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 520px; margin-inline: auto">
      <fs-field label="To Kenji, in Osaka">
        <textarea fsTextarea rows="3" [readOnly]="waits()" [(value)]="words"></textarea>
      </fs-field>
      @if (waits() && at()) {
        <div fsAlert tone="info" live="polite">
          <div fsAlertTitle>It waits</div>
          <div fsAlertDescription>Kenji gets it on {{ there(at()!) }}, in Osaka.</div>
          <div fsAlertActions>
            <button fsButton size="sm" (press)="waits.set(false)">Stop it</button>
          </div>
        </div>
      } @else {
        <div fsStack direction="row" [gap]="2" wrap>
          @for (row of TIMES; track row.value) {
            <button
              fsButton
              size="sm"
              [attr.aria-pressed]="at() === row.value"
              [variant]="at() === row.value ? 'secondary' : 'outline'"
              (press)="at.set(row.value)"
            >
              {{ row.label }}
            </button>
          }
        </div>
        <fs-field label="Or at">
          <fs-date-time-picker
            [clearable]="false"
            min="2027-01-19T12:00"
            [(value)]="at"
          />
        </fs-field>
        <p fsText size="sm" [tone]="asleep() ? 'danger' : 'muted'">
          {{
            at()
              ? '' +
                there(at()!) +
                ' in Osaka' +
                (asleep() ? '. Most people sleep then.' : '')
              : 'Choose a time'
          }}
        </p>
        <div fsStack direction="row" [gap]="2" justify="end">
          <button fsButton [disabled]="!words().trim()" (press)="toast.success('Sent')">
            Send now
          </button>
          <button
            fsButton
            variant="primary"
            [disabled]="!at() || !words().trim()"
            (press)="waits.set(true)"
          >
            Send later
          </button>
        </div>
      }
    </div>
  `,
})
export class ScheduleMessage {
  protected readonly there = there;
  protected readonly TIMES = TIMES;
  protected readonly toast = toast;
  protected readonly words = signal('The glass is on its way. Can you be at the gate?');
  protected readonly at = signal<string | null>('2027-01-20T08:00');
  protected readonly waits = signal(false);
  protected readonly hour = computed(() =>
    this.at() ? (Number(this.at()!.slice(11, 13)) + AHEAD) % 24 : 12
  );
  protected readonly asleep = computed(() => this.hour() < 7 || this.hour() >= 22);
}
