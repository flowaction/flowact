import { Component, effect, signal } from '@angular/core';
import {
  Bubble,
  Button,
  Card,
  CardContent,
  Message,
  MessageContent,
  MessageFooter,
  type Question,
  Questionnaire,
  type QuestionnaireAnswers,
  Stack,
  Trace,
  TraceStep,
} from '@flowact/ui-angular';

const QUESTIONS: readonly Question[] = [
  {
    name: 'glass',
    title: 'Which glass should the offer have?',
    required: true,
    choices: [
      { value: 'double', label: 'Two panes' },
      { value: 'triple', label: 'Three panes' },
    ],
  },
  {
    name: 'days',
    title: 'Which days can we work?',
    required: true,
    multiple: true,
    choices: [
      { value: 'week', label: 'Monday to Friday' },
      { value: 'saturday', label: 'Saturday' },
    ],
  },
  { name: 'note', title: 'Anything Clara should read first?', text: true },
];

/** The assistant lacks something. It asks, and goes on with your answer. */
@Component({
  selector: 'app-assistant-question',
  imports: [
    Bubble,
    Button,
    Card,
    CardContent,
    Message,
    MessageContent,
    MessageFooter,
    Questionnaire,
    Stack,
    Trace,
    TraceStep,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 600px; margin-inline: auto">
      <article fsMessage side="end">
        <div fsMessageContent>
          <div fsBubble variant="primary">Write the offer for Clara.</div>
        </div>
      </article>
      <ol fsTrace>
        <li
          fsTraceStep
          label="Read the last three offers"
          state="done"
          time="0.8 s"
        ></li>
        <li
          fsTraceStep
          label="Ask what is missing"
          [state]="answers() ? 'done' : 'running'"
        ></li>
        @if (answers()) {
          <li
            fsTraceStep
            label="Write the offer"
            [state]="done() ? 'done' : 'running'"
          ></li>
        }
      </ol>
      @if (!answers()) {
        <div fsCard>
          <div fsCardContent>
            <fs-questionnaire [questions]="QUESTIONS" (submit)="answers.set($event)" />
          </div>
        </div>
      } @else if (done()) {
        <article fsMessage side="start">
          <div fsMessageContent>
            <div fsBubble>
              The offer is ready:
              {{
                chose('glass', 'triple')
                  ? 'three panes, 14,200 euros'
                  : 'two panes, 12,600 euros'
              }}.
              {{
                chose('days', 'saturday')
                  ? 'It takes five days, with a Saturday.'
                  : 'It takes six days.'
              }}
            </div>
            <div fsMessageFooter>
              <button
                fsButton
                size="sm"
                variant="ghost"
                (press)="answers.set(undefined); done.set(false)"
              >
                Answer again
              </button>
            </div>
          </div>
        </article>
      }
    </div>
  `,
})
export class AssistantQuestion {
  protected readonly QUESTIONS = QUESTIONS;
  protected readonly answers = signal<QuestionnaireAnswers | undefined>(undefined);
  protected readonly done = signal(false);
  protected readonly chose = (question: string, choice: string) =>
    this.answers()?.[question]?.choices.includes(choice);

  constructor() {
    effect((onCleanup) => {
      if (!this.answers() || this.done()) return;
      const timer = setTimeout(() => {
        this.done.set(true);
      }, 1500);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
