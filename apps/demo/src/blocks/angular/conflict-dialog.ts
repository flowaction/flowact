import { Component, computed, signal } from '@angular/core';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Dialog,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  RadioGroup,
  Stack,
  toast,
  Trigger,
} from '@flowact/ui-angular';

const TASKS = [
  {
    id: 'glass',
    name: 'Install the glass',
    days: 'Jan 21 to Jan 28',
    who: 'Kenji Arai',
  },
  {
    id: 'repair',
    name: 'Repair at Pier 3',
    days: 'Jan 25 to Jan 26',
    who: 'Kenji Arai',
  },
];
const WAYS = [
  {
    value: 'person',
    label: 'Give the repair to Ola',
    description: 'Ola is free on both days.',
  },
  {
    value: 'later',
    label: 'Move the repair to January 29',
    description: 'It is due on February 1.',
  },
  {
    value: 'both',
    label: 'Keep both',
    description: 'Kenji has 16 hours of work on two days.',
  },
];

/** Two tasks want the same person. The dialog says so before anything moves, and offers three ways out. */
@Component({
  selector: 'app-conflict-dialog',
  imports: [
    Alert,
    AlertDescription,
    AlertTitle,
    Badge,
    Button,
    Dialog,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    RadioGroup,
    Stack,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3">
      <ul fsItemList divided>
        @for (one of tasks(); track one.id) {
          <li>
            <div fsItem size="sm">
              <div fsItemContent>
                <div fsItemTitle>{{ one.name }}</div>
                <p fsItemDescription>{{ one.days }}, {{ one.who }}</p>
              </div>
              @if (clash()) {
                <div fsItemActions>
                  <span fsBadge size="sm" tone="warning">Same person</span>
                </div>
              }
            </div>
          </li>
        }
      </ul>
      <div fsStack direction="row" [gap]="2">
        <button fsButton variant="primary" [disabled]="!clash()" [fsTrigger]="dialog">
          Solve it
        </button>
        <fs-dialog #dialog title="Kenji is booked twice" size="sm" [(open)]="open">
          @if (open()) {
            <div fsStack [gap]="4">
              <div fsAlert tone="warning">
                <div fsAlertTitle>January 25 and 26</div>
                <div fsAlertDescription>
                  Install the glass and Repair at Pier 3 are on the same days.
                </div>
              </div>
              <fs-radio-group
                label="What to do"
                [items]="WAYS"
                [(value)]="way"
                variant="card"
              />
              <div fsStack direction="row" [gap]="2" justify="end">
                <button fsButton variant="ghost" (press)="open.set(false)">
                  Not now
                </button>
                <button fsButton variant="primary" (press)="doIt()">Do it</button>
              </div>
            </div>
          }
        </fs-dialog>
        @if (done()) {
          <button fsButton variant="ghost" (press)="done.set(undefined)">
            Start again
          </button>
        }
      </div>
    </div>
  `,
})
export class ConflictDialog {
  protected readonly WAYS = WAYS;
  protected readonly way = signal('person');
  protected readonly done = signal<string | undefined>(undefined);
  protected readonly open = signal(false);
  protected readonly tasks = computed(() =>
    TASKS.map((one) =>
      one.id !== 'repair'
        ? one
        : this.done() === 'person'
          ? { ...one, who: 'Ola Berg' }
          : this.done() === 'later'
            ? { ...one, days: 'Jan 29 to Feb 1' }
            : one
    )
  );
  protected readonly clash = computed(() => !this.done() || this.done()! === 'both');
  protected readonly doIt = () => {
    this.done.set(this.way());
    this.open.set(false);
    toast.success(
      this.way() === 'both' ? 'Both stay with Kenji' : 'Nobody is booked twice'
    );
  };
}
