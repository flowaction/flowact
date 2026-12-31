import { Component, computed, signal } from '@angular/core';
import {
  AlertDialog,
  Button,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyTitle,
  Heading,
  Progress,
  Stack,
  Text,
  Trigger,
} from '@flowact/ui-angular';

const STEPS = [
  { title: 'Which rooms?', text: 'Count every room with a window.' },
  { title: 'How old is the house?', text: 'A guess is fine.' },
  { title: 'When can we come?', text: 'Any morning in the next two weeks.' },
  { title: 'All done', text: 'You get an offer by Friday.' },
];

/** A task that takes over the page: its name, how far you are, and a way out that asks first. */
@Component({
  selector: 'app-step-header',
  imports: [
    AlertDialog,
    Button,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyTitle,
    Heading,
    Progress,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    @if (left()) {
      <div fsEmpty style="margin-inline: auto">
        <div fsEmptyTitle>Your answers are kept</div>
        <div fsEmptyDescription>
          You stopped at step {{ at() + 1 }} of {{ STEPS.length }}.
        </div>
        <div fsEmptyActions>
          <button fsButton variant="primary" (press)="left.set(false)">Go on</button>
        </div>
      </div>
    } @else {
      <div
        fsStack
        [gap]="0"
        style="border: 1px solid var(--fs-border); border-radius: 8px; overflow: hidden"
      >
        <header fsStack direction="row" [gap]="3" align="center" style="padding: 12px">
          <button fsButton label="Leave" variant="ghost" [fsTrigger]="dialog">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <fs-alert-dialog
            #dialog
            title="Leave the offer?"
            description="Your answers are kept for a week."
            [onConfirm]="confirm"
            [messages]="{ confirm: 'Leave', cancel: 'Stay' }"
          />
          <p fsText weight="medium" style="margin-inline-end: auto">New offer</p>
          <p fsText size="sm" tone="muted">Step {{ at() + 1 }} of {{ STEPS.length }}</p>
        </header>
        <fs-progress
          label="How far you are"
          hideLabel
          size="sm"
          [value]="at() + 1"
          [max]="STEPS.length"
        />
        <div fsStack [gap]="5" align="center" style="padding: 56px 20px">
          <div fsStack [gap]="2" align="center">
            <h3 fsHeading [size]="2">{{ title() }}</h3>
            <p fsText tone="muted">{{ text() }}</p>
          </div>
          <div fsStack direction="row" [gap]="2">
            <button fsButton [disabled]="!at()" (press)="at.set(at() - 1)">Back</button>
            <button
              fsButton
              variant="primary"
              [disabled]="at() === STEPS.length - 1"
              (press)="at.set(at() + 1)"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class StepHeader {
  protected readonly STEPS = STEPS;
  protected readonly at = signal(1);
  protected readonly left = signal(false);
  protected readonly title = computed(() => STEPS[this.at()]!.title);
  protected readonly text = computed(() => STEPS[this.at()]!.text);
  protected readonly confirm = () => {
    this.left.set(true);
  };
}
