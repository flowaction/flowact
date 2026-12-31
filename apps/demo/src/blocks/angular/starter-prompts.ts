import { Component, signal } from '@angular/core';
import {
  Bubble,
  Button,
  Heading,
  Message,
  MessageContent,
  PromptInput,
  Stack,
  ToggleGroup,
  Trace,
  TraceStep,
  type PromptMessage,
} from '@flowact/ui-angular';

const KINDS = {
  Plan: [
    'Which task can wait?',
    'What if the glass is a week late?',
    'Who has too much in February?',
  ],
  Write: [
    'A letter to Clara about the delay',
    'The minutes of Monday',
    'An offer for three panes',
  ],
  Count: [
    'What has the glass cost so far?',
    'Hours of each person in January',
    'Orders that are not paid',
  ],
} as const;

/** An empty talk with an assistant: questions that fit, by what you want to do. */
@Component({
  selector: 'app-starter-prompts',
  imports: [
    Bubble,
    Button,
    Heading,
    Message,
    MessageContent,
    PromptInput,
    Stack,
    ToggleGroup,
    Trace,
    TraceStep,
  ],
  template: `
    @if (asked()) {
      <div fsStack [gap]="4" style="max-inline-size: 600px; margin-inline: auto">
        <article fsMessage side="end">
          <div fsMessageContent>
            <div fsBubble variant="primary">{{ asked()! }}</div>
          </div>
        </article>
        <ol fsTrace>
          <li fsTraceStep label="Read the plan" state="running"></li>
        </ol>
        <div fsStack direction="row">
          <button fsButton size="sm" (press)="asked.set(undefined); text.set('')">
            New talk
          </button>
        </div>
      </div>
    } @else {
      <div fsStack [gap]="4" style="max-inline-size: 600px; margin-inline: auto">
        <h3 fsHeading [size]="2" style="text-align: center">
          What can I do for you, Hana?
        </h3>
        <fs-prompt-input
          label="Your question"
          placeholder="Ask anything about the project"
          [(value)]="text"
          [onSubmit]="submit"
        />
        <div fsStack align="center">
          <fs-toggle-group
            label="What for"
            size="sm"
            [items]="whatForItems"
            [value]="[kind()]"
            (valueChange)="whatFor($event)"
            variant="segmented"
            [emptiable]="false"
          />
        </div>
        <div fsStack [gap]="2">
          @for (one of KINDS[kind()]; track one) {
            <button
              fsButton
              variant="outline"
              style="justify-content: start"
              (press)="text.set(one)"
            >
              {{ one }}
            </button>
          }
        </div>
      </div>
    }
  `,
})
export class StarterPrompts {
  protected readonly KINDS = KINDS;
  protected readonly kind = signal<keyof typeof KINDS>('Plan');
  protected readonly text = signal('');
  protected readonly asked = signal<string | undefined>(undefined);
  protected readonly submit = ({ text: is }: PromptMessage) => {
    this.asked.set(is);
  };
  protected readonly whatForItems = Object.keys(KINDS).map((value) => ({
    value,
    label: value,
  }));
  protected readonly whatFor = ([next]: string[]) => {
    if (next) this.kind.set(next as keyof typeof KINDS);
  };
}
