import { Component, signal } from '@angular/core';
import {
  Bubble,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Message,
  MessageContent,
  MessageHeader,
  MessageName,
  MessageScroller,
  PromptInput,
  Stack,
  type PromptMessage,
} from '@flowact/ui-angular';

interface Said {
  readonly from: 'me' | 'bot' | 'Ines Moreau';
  readonly text: string;
}
const HELLO: readonly Said[] = [{ from: 'bot', text: 'Hello. What is it about?' }];
const ANSWERS: Readonly<Record<string, string>> = {
  'My delivery': 'It leaves on Monday and is with you on Tuesday before noon.',
  'A bill': 'You find every bill under Account, then Bills.',
};

/** Help at the edge of a page: an answer at once, and a person when it is not enough. */
@Component({
  selector: 'app-support-widget',
  imports: [
    Bubble,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Message,
    MessageContent,
    MessageHeader,
    MessageName,
    MessageScroller,
    PromptInput,
    Stack,
  ],
  template: `
    <div
      fsStack
      [gap]="3"
      align="end"
      style="max-inline-size: 380px; min-block-size: 460px; margin-inline: auto; justify-content: end"
    >
      @if (open()) {
        <div fsCard style="inline-size: 100%">
          <div fsCardHeader>
            <h3 fsCardTitle>{{ person() ? 'Ines Moreau' : 'Help' }}</h3>
            <p fsCardDescription>
              {{ person() ? 'Answers in a minute' : 'Answers at once' }}
            </p>
          </div>
          <div fsCardContent>
            <div fsStack [gap]="3">
              <div style="display: grid; block-size: 200px">
                <fs-message-scroller [messages]="{ label: 'What was said' }">
                  @for (row of said(); track $index; let i = $index) {
                    <article fsMessage [side]="row.from === 'me' ? 'end' : 'start'">
                      <div fsMessageContent>
                        @if (row.from === 'Ines Moreau') {
                          <div fsMessageHeader>
                            <span fsMessageName>{{ row.from }}</span>
                          </div>
                        }
                        <div
                          fsBubble
                          [variant]="row.from === 'me' ? variantOf : undefined"
                        >
                          {{ row.text }}
                        </div>
                      </div>
                    </article>
                  }
                </fs-message-scroller>
              </div>
              <div fsStack direction="row" [gap]="2" wrap>
                @for (text of rows; track text) {
                  <button fsButton size="xs" (press)="ask(text)">{{ text }}</button>
                }
                @if (!person()) {
                  <button fsButton size="xs" (press)="getAPerson()">
                    Get a person
                  </button>
                }
              </div>
              <fs-prompt-input
                label="Your question"
                placeholder="Write a message"
                [onSubmit]="submit"
              />
            </div>
          </div>
        </div>
      }
      <button
        fsButton
        variant="primary"
        [attr.aria-expanded]="open()"
        (press)="open.set(!open())"
      >
        {{ open() ? 'Close the help' : 'Help' }}
      </button>
    </div>
  `,
})
export class SupportWidget {
  protected readonly open = signal(true);
  protected readonly said = signal(HELLO);
  protected readonly person = signal(false);
  protected readonly ask = (text: string) => {
    this.said.set([
      ...this.said(),
      { from: 'me', text },
      this.person()
        ? { from: 'Ines Moreau', text: 'I am looking at it.' }
        : {
            from: 'bot',
            text: ANSWERS[text] ?? 'I am not sure. Shall I get a person?',
          },
    ]);
  };
  protected readonly variantOf = 'primary' as const;
  protected readonly rows = Object.keys(ANSWERS);
  protected readonly getAPerson = () => {
    this.person.set(true);
    this.said.set([
      ...this.said(),
      { from: 'Ines Moreau', text: 'Hello, this is Ines. I have read what you wrote.' },
    ]);
  };
  protected readonly submit = ({ text }: PromptMessage) => this.ask(text);
}
