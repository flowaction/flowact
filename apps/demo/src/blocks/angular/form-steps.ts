import { Component, computed, signal } from '@angular/core';
import {
  Button,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  DatePicker,
  Field,
  FieldGroup,
  Form,
  type FormValues,
  Input,
  NumberInput,
  Stack,
  Stepper,
  toast,
} from '@flowact/ui-angular';

const STEPS = [
  { value: 'who', label: 'Who' },
  { value: 'when', label: 'When' },
  { value: 'check', label: 'Check' },
];
const EMPTY = { name: '', mail: '', day: '2027-02-01', people: 4 };

/** Three short steps and a look at everything before it is sent. */
@Component({
  selector: 'app-form-steps',
  imports: [
    Button,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    DatePicker,
    Field,
    FieldGroup,
    Form,
    Input,
    NumberInput,
    Stack,
    Stepper,
  ],
  template: `
    <div fsStack [gap]="5" style="max-inline-size: 560px; margin-inline: auto">
      <fs-stepper
        label="Book a visit"
        [items]="STEPS"
        [value]="STEPS[step()]!.value"
        [clickable]="false"
      />
      @for (key of [step()]; track key) {
        <form fsForm [onSubmit]="next">
          <div fsFieldGroup>
            @if (step() === 0) {
              <fs-field label="Name" name="name" required>
                <input fsInput [defaultValue]="said().name" autocomplete="off" />
              </fs-field>
              <fs-field label="Mail" name="mail" required>
                <input
                  fsInput
                  type="email"
                  [defaultValue]="said().mail"
                  autocomplete="off"
                />
              </fs-field>
            }
            @if (step() === 1) {
              <fs-field label="Day" name="day" required>
                <fs-date-picker [defaultValue]="said().day" min="2027-01-20" />
              </fs-field>
              <fs-field label="People" name="people" required>
                <fs-number-input
                  [min]="1"
                  [max]="20"
                  [defaultValue]="defaultValueOf()"
                />
              </fs-field>
            }
            @if (step() === 2) {
              <dl fsDataList divided>
                @for (row of rows(); track row[0]) {
                  <div fsDataListItem>
                    <dt fsDataListLabel>{{ row[0] }}</dt>
                    <dd fsDataListValue>{{ row[1] }}</dd>
                  </div>
                }
              </dl>
            }
            <div fsStack direction="row" justify="between">
              <button
                fsButton
                variant="ghost"
                [disabled]="!step()"
                (press)="step.set(step() - 1)"
              >
                Back
              </button>
              <button fsButton type="submit" variant="primary">
                {{ step() === 2 ? 'Book' : 'Next' }}
              </button>
            </div>
          </div>
        </form>
      }
    </div>
  `,
})
export class FormSteps {
  protected readonly STEPS = STEPS;
  protected readonly step = signal(0);
  protected readonly said = signal(EMPTY);
  protected readonly next = (values: FormValues) => {
    const saidBefore = this.said();
    this.said.set({ ...saidBefore, ...values } as {
      name: string;
      mail: string;
      day: string;
      people: number;
    });
    if (this.step() < 2) {
      this.step.set(this.step() + 1);
      return;
    }
    toast.success(`The visit for ${saidBefore.name} is booked`);
    this.said.set(EMPTY);
    this.step.set(0);
  };
  protected readonly defaultValueOf = computed(() => Number(this.said().people));
  protected readonly rows = computed(() => [
    ['Name', this.said().name],
    ['Mail', this.said().mail],
    ['Day', this.said().day],
    ['People', String(this.said().people)],
  ]);
}
