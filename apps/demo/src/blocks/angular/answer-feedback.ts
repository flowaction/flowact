import { Component, signal } from '@angular/core';
import {
  Bubble,
  Button,
  Card,
  CardContent,
  CheckboxGroup,
  CopyButton,
  Message,
  MessageActions,
  MessageContent,
  MessageFooter,
  Stack,
  Text,
} from '@flowact/ui-angular';

const TEXTS = [
  'Move the lights to Monday. The glass is done on Thursday, and Friday stays free for a check.',
  'Keep the lights on Friday and let Ines start in the west bay, where the glass goes in first.',
];
const WHY = ['Not true', 'Too long', 'Did not answer it'].map((value) => ({
  value,
  label: value,
}));

/** What you can do with an answer: copy it, ask for another, and say what was wrong. */
@Component({
  selector: 'app-answer-feedback',
  imports: [
    Bubble,
    Button,
    Card,
    CardContent,
    CheckboxGroup,
    CopyButton,
    Message,
    MessageActions,
    MessageContent,
    MessageFooter,
    Stack,
    Text,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 600px; margin-inline: auto">
      <article fsMessage side="end">
        <div fsMessageContent>
          <div fsBubble variant="primary">When should the lights go in?</div>
        </div>
      </article>
      <article fsMessage side="start">
        <div fsMessageContent>
          <div fsBubble>{{ TEXTS[at()] }}</div>
          <div fsMessageFooter>
            <span fsMessageActions style="flex-wrap: wrap">
              <button fsCopyButton [value]="TEXTS[at()]!" size="xs"></button>
              <button fsButton size="xs" variant="ghost" (press)="turn(1 - at())">
                Another answer
              </button>
              <p fsText size="sm" tone="muted">{{ at() + 1 }} of 2</p>
              <div fsStack direction="row" [gap]="1">
                <button
                  fsButton
                  size="xs"
                  [variant]="said() === 'good' ? 'secondary' : 'ghost'"
                  [attr.aria-pressed]="said() === 'good'"
                  (press)="said.set(said() === 'good' ? undefined : 'good')"
                >
                  Good
                </button>
                <button
                  fsButton
                  size="xs"
                  [variant]="said() === 'bad' ? 'secondary' : 'ghost'"
                  [attr.aria-pressed]="said() === 'bad'"
                  (press)="said.set(said() === 'bad' ? undefined : 'bad')"
                >
                  Not good
                </button>
              </div>
            </span>
          </div>
        </div>
      </article>
      @if (said() === 'bad') {
        <div fsCard>
          <div fsCardContent>
            <div fsStack [gap]="3">
              <fs-checkbox-group
                label="What was wrong?"
                [items]="WHY"
                [(value)]="why"
              />
              <div fsStack direction="row" [gap]="2" justify="end">
                <button
                  fsButton
                  size="sm"
                  variant="primary"
                  [disabled]="!why().length"
                  (press)="said.set('told')"
                >
                  Send
                </button>
              </div>
            </div>
          </div>
        </div>
      }
      <p fsText role="status" size="sm" tone="muted">
        {{
          said() === 'told'
            ? 'Thank you. The next answers get better from this.'
            : said() === 'good'
              ? 'Good to know.'
              : ''
        }}
      </p>
    </div>
  `,
})
export class AnswerFeedback {
  protected readonly TEXTS = TEXTS;
  protected readonly WHY = WHY;
  protected readonly at = signal(0);
  protected readonly said = signal<'good' | 'bad' | 'told' | undefined>(undefined);
  protected readonly why = signal<readonly string[]>([]);
  protected readonly turn = (next: number) => {
    this.at.set(next);
    this.said.set(undefined);
    this.why.set([]);
  };
}
