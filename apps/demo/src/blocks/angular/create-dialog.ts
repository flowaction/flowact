import { Component, signal } from '@angular/core';
import {
  Badge,
  Button,
  DatePicker,
  Dialog,
  Field,
  FieldGroup,
  Form,
  type FormValues,
  Heading,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Select,
  Stack,
  toast,
  Trigger,
} from '@flowact/ui-angular';

const WEIGHT = [
  { value: 'High', label: 'High' },
  { value: 'Normal', label: 'Normal' },
  { value: 'Low', label: 'Low' },
];
const FIRST = [
  { name: 'Order the glass', due: '2027-01-15', weight: 'High' },
  { name: 'Remove old frames', due: '2027-01-20', weight: 'Normal' },
];
const dayText = (day: string) =>
  new Date(day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

/** A few fields in a window, and the new record at the top of the list. */
@Component({
  selector: 'app-create-dialog',
  imports: [
    Badge,
    Button,
    DatePicker,
    Dialog,
    Field,
    FieldGroup,
    Form,
    Heading,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Select,
    Stack,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" justify="between" align="center">
        <h3 fsHeading [size]="3">Tasks</h3>
        <button fsButton variant="primary" [fsTrigger]="dialog">New task</button>
        <fs-dialog #dialog title="New task" size="sm" [(open)]="open">
          @if (open()) {
            <form fsForm [onSubmit]="add">
              <div fsFieldGroup>
                <fs-field label="Name" name="name" required>
                  <input fsInput autocomplete="off" />
                </fs-field>
                <fs-field label="Due" name="due" required>
                  <fs-date-picker defaultValue="2027-01-22" />
                </fs-field>
                <fs-field label="Weight" name="weight">
                  <fs-select [items]="WEIGHT" defaultValue="Normal" />
                </fs-field>
                <div fsStack direction="row" [gap]="2" justify="end">
                  <button fsButton variant="ghost" (press)="open.set(false)">
                    Cancel
                  </button>
                  <button fsButton type="submit" variant="primary">Add</button>
                </div>
              </div>
            </form>
          }
        </fs-dialog>
      </div>
      <ul fsItemList divided>
        @for (one of tasks(); track tasks().length - i; let i = $index) {
          <li>
            <div fsItem size="sm">
              <div fsItemContent>
                <div fsItemTitle>{{ one.name }}</div>
                <p fsItemDescription>Due {{ dayText(one.due) }}</p>
              </div>
              <div fsItemActions>
                <span
                  fsBadge
                  size="sm"
                  [tone]="one.weight === 'High' ? toneOf : undefined"
                >
                  {{ one.weight }}
                </span>
              </div>
            </div>
          </li>
        }
      </ul>
    </div>
  `,
})
export class CreateDialog {
  protected readonly WEIGHT = WEIGHT;
  protected readonly dayText = dayText;
  protected readonly tasks = signal(FIRST);
  protected readonly open = signal(false);
  protected readonly add = ({ name, due, weight }: FormValues) => {
    this.tasks.set([
      { name: String(name), due: String(due), weight: String(weight) },
      ...this.tasks(),
    ]);
    this.open.set(false);
    toast.success(`${String(name)} added`);
  };
  protected readonly toneOf = 'warning' as const;
}
