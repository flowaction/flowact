import { Component, signal } from '@angular/core';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  DatePicker,
  Empty,
  EmptyActions,
  EmptyTitle,
  Field,
  Form,
  Input,
  RadioGroup,
  Select,
  Stack,
  Switch,
  Textarea,
} from '@flowact/ui-angular';

const KINDS = [
  { value: 'repair', label: 'Something is broken' },
  { value: 'visit', label: 'I want a visit' },
  { value: 'bill', label: 'A question about a bill' },
];
const PARTS = ['Window', 'Door', 'Heating', 'Light'].map((value) => ({
  value,
  label: value,
}));

/** Each answer decides what is asked next. What does not apply is not there. */
@Component({
  selector: 'app-conditional-fields',
  imports: [
    Alert,
    AlertDescription,
    AlertTitle,
    Button,
    DatePicker,
    Empty,
    EmptyActions,
    EmptyTitle,
    Field,
    Form,
    Input,
    RadioGroup,
    Select,
    Stack,
    Switch,
    Textarea,
  ],
  template: `
    @if (sent()) {
      <div fsEmpty style="margin-inline: auto">
        <div fsEmptyTitle>
          {{
            danger() && kind() === 'repair'
              ? 'We call you in ten minutes'
              : 'We answer today'
          }}
        </div>
        <div fsEmptyActions>
          <button fsButton (press)="sent.set(false)">Ask something else</button>
        </div>
      </div>
    } @else {
      <form
        fsForm
        style="max-inline-size: 520px; margin-inline: auto"
        [onSubmit]="submit"
      >
        <div fsStack [gap]="4">
          <fs-radio-group label="What is it about?" [items]="KINDS" [(value)]="kind" />
          @if (kind() === 'repair') {
            <fs-field label="What is broken?" required>
              <fs-select [items]="PARTS" placeholder="Choose one" [(value)]="part" />
            </fs-field>
            <fs-switch label="Somebody could get hurt" [(checked)]="danger" />
            @if (danger()) {
              <div fsAlert tone="warning">
                <div fsAlertTitle>Keep people away from it</div>
                <div fsAlertDescription>Leave a number, and we call you first.</div>
              </div>
            }
          }
          @if (kind() === 'repair' && danger()) {
            <fs-field label="Your number" name="phone" required>
              <input fsInput type="tel" autocomplete="tel" />
            </fs-field>
          }
          @if (kind() === 'visit') {
            <fs-field label="Which day suits you?" required>
              <fs-date-picker min="2027-01-19" [(value)]="day" />
            </fs-field>
          }
          @if (kind() === 'bill') {
            <fs-field
              label="Number of the bill"
              name="bill"
              required
              description="At the top right, like 2027-014"
            >
              <input fsInput />
            </fs-field>
          }
          <fs-field label="Anything else?" name="more">
            <textarea fsTextarea rows="2"></textarea>
          </fs-field>
          <div fsStack direction="row" justify="end">
            <button fsButton type="submit" variant="primary">Send</button>
          </div>
        </div>
      </form>
    }
  `,
})
export class ConditionalFields {
  protected readonly KINDS = KINDS;
  protected readonly PARTS = PARTS;
  protected readonly kind = signal('repair');
  protected readonly part = signal<string | null>(null);
  protected readonly danger = signal(false);
  protected readonly day = signal<string | null>(null);
  protected readonly sent = signal(false);
  protected readonly submit = () => {
    this.sent.set(true);
  };
}
