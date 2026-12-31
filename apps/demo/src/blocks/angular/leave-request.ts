import { Component, computed, signal } from '@angular/core';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Avatar,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DatePicker,
  type DateRange,
  Field,
  FieldGroup,
  Form,
  Select,
  Stack,
  Text,
  Textarea,
  toast,
} from '@flowact/ui-angular';

const LEFT = 12;
const DAY = 86_400_000;
const AWAY = [
  { who: 'Ola Berg', start: '2027-02-08', end: '2027-02-12' },
  { who: 'Ruth Okafor', start: '2027-02-11', end: '2027-02-19' },
];
const KINDS = [
  { value: 'holiday', label: 'Holiday' },
  { value: 'family', label: 'Family' },
  { value: 'other', label: 'Something else' },
];
const workdays = (range: DateRange | null) => {
  if (!range?.start || !range.end) return 0;
  let days = 0;
  for (let at = Date.parse(range.start); at <= Date.parse(range.end); at += DAY)
    if (new Date(at).getUTCDay() % 6) days++;
  return days;
};

/** Ask for days off, and see at once who else is away and how many days are left. */
@Component({
  selector: 'app-leave-request',
  imports: [
    Alert,
    AlertDescription,
    AlertTitle,
    Avatar,
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    DatePicker,
    Field,
    FieldGroup,
    Form,
    Select,
    Stack,
    Text,
    Textarea,
  ],
  template: `
    <div fsCard style="max-inline-size: 520px; margin-inline: auto">
      <div fsCardHeader><h3 fsCardTitle>Ask for days off</h3></div>
      <div fsCardContent>
        <form fsForm [onSubmit]="submit">
          <div fsFieldGroup>
            <fs-field label="Days" name="days" required>
              <fs-date-picker range min="2027-01-20" [(value)]="range" />
            </fs-field>
            <p fsText size="sm" tone="muted" role="status">
              {{
                days()
                  ? '' +
                    days() +
                    ' working days. ' +
                    (LEFT - days()) +
                    ' of ' +
                    LEFT +
                    ' are left after that.'
                  : 'Choose the first and the last day.'
              }}
            </p>
            @if (also().length > 0) {
              <div fsAlert tone="warning">
                <div fsAlertTitle>
                  {{
                    also().length === 1
                      ? 'One other person is'
                      : '' + also().length + ' others are'
                  }}
                  away then
                </div>
                <div fsAlertDescription>
                  <div fsStack direction="row" [gap]="3" wrap>
                    @for (row of also(); track row.who) {
                      <div fsStack direction="row" [gap]="1" align="center">
                        <fs-avatar [name]="row.who" size="xs" decorative />
                        {{ row.who }}
                      </div>
                    }
                  </div>
                </div>
              </div>
            }
            <fs-field label="Kind" name="kind">
              <fs-select [items]="KINDS" defaultValue="holiday" />
            </fs-field>
            <fs-field label="A word for Hana" name="note">
              <textarea fsTextarea rows="2"></textarea>
            </fs-field>
            <button
              fsButton
              type="submit"
              variant="primary"
              [disabled]="!days() || days() > LEFT"
            >
              Ask
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
})
export class LeaveRequest {
  protected readonly LEFT = LEFT;
  protected readonly KINDS = KINDS;
  protected readonly range = signal<DateRange | null>({
    start: '2027-02-10',
    end: '2027-02-12',
  });
  protected readonly days = computed(() => workdays(this.range()));
  protected readonly also = computed(() =>
    AWAY.filter(
      (one) =>
        this.range()?.start &&
        this.range()!.end &&
        one.start <= this.range()!.end! &&
        one.end >= this.range()!.start!
    )
  );
  protected readonly submit = () => {
    void toast.success(`Hana has your request for ${this.days()} days`);
  };
}
