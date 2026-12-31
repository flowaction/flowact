import { Component, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  Heading,
  PromptInput,
  Separator,
  Stack,
  Text,
  type PromptMessage,
} from '@flowact/ui-angular';

interface Said {
  readonly who: string;
  readonly when: string;
  readonly text: string;
}
const FIRST: readonly Said[] = [
  {
    who: 'Hana Seo',
    when: 'Yesterday, 09:12',
    text: 'Can the glass come a week earlier? The crew is free from Monday.',
  },
  {
    who: 'Kenji Arai',
    when: 'Yesterday, 11:40',
    text: 'Porto can send it on Monday, for 180 euros more.',
  },
];

/** Comments under a record, with answers, and a way to close the matter. */
@Component({
  selector: 'app-comment-thread',
  imports: [
    Avatar,
    Badge,
    Button,
    Card,
    CardContent,
    Heading,
    PromptInput,
    Separator,
    Stack,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 620px; margin-inline: auto">
      <div fsCardContent>
        <div fsStack [gap]="4">
          <div fsStack direction="row" [gap]="2" align="center">
            <h3 fsHeading [size]="4" style="flex: 1">Delivery of the glass</h3>
            @if (closed()) {
              <span fsBadge tone="success">Settled</span>
            }
            <button fsButton size="sm" (press)="closed.set(!closed())">
              {{ closed() ? 'Open again' : 'Settle' }}
            </button>
          </div>
          <ul fsStack [gap]="4" style="margin: 0; padding: 0; list-style: none">
            @for (one of said(); track $index; let i = $index) {
              <li fsStack direction="row" [gap]="3">
                <fs-avatar [name]="one.who" size="sm" decorative />
                <div fsStack [gap]="1" style="min-inline-size: 0">
                  <div fsStack direction="row" [gap]="2" align="center" wrap>
                    <strong fsText weight="medium">{{ one.who }}</strong>
                    <p fsText tone="muted" size="sm">{{ one.when }}</p>
                  </div>
                  <p fsText>{{ one.text }}</p>
                </div>
              </li>
            }
          </ul>
          <div fsSeparator></div>
          @if (closed()) {
            <p fsText tone="muted" size="sm">Open it again to write.</p>
          } @else {
            <fs-prompt-input
              label="Your answer"
              placeholder="Write an answer"
              [onSubmit]="submit"
            />
          }
        </div>
      </div>
    </div>
  `,
})
export class CommentThread {
  protected readonly said = signal(FIRST);
  protected readonly closed = signal(false);
  protected readonly submit = ({ text }: PromptMessage) => {
    this.said.set([...this.said(), { who: 'You', when: 'Now', text }]);
  };
}
