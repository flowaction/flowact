import { Component, signal } from '@angular/core';
import {
  Badge,
  Bubble,
  Button,
  Card,
  CardContent,
  CopyButton,
  Item,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Message,
  MessageContent,
  Popover,
  Stack,
  Text,
  toast,
  ToggleGroup,
  Trigger,
} from '@flowact/ui-angular';

const SOURCES = [
  {
    title: 'Offer Porto.pdf, page 2',
    text: 'Delivery on Monday is possible for a further 180 euros.',
  },
  { title: 'Plan, Install the glass', text: 'January 21 to January 28, Kenji Arai.' },
  { title: 'Crane booking 118', text: 'Thursday, 08:00 to 13:00.' },
];
const ANSWER: readonly (readonly [string, number])[] = [
  ['Yes. Porto can send the glass on Monday for 180 euros more', 0],
  ['Kenji is free from January 21, so the work can start two days earlier', 1],
  ['The crane is only booked for Thursday, and someone has to move it', 2],
];
const HELPED = [
  { value: 'yes', label: 'It helped' },
  { value: 'no', label: 'It did not' },
];

/** An answer with a number at every claim. The number opens the place it comes from. */
@Component({
  selector: 'app-answer-sources',
  imports: [
    Badge,
    Bubble,
    Button,
    Card,
    CardContent,
    CopyButton,
    Item,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Message,
    MessageContent,
    Popover,
    Stack,
    Text,
    ToggleGroup,
    Trigger,
  ],
  template: `
    <div fsCard style="max-inline-size: 620px; margin-inline: auto">
      <div fsCardContent>
        <div fsStack [gap]="4">
          <article fsMessage side="end">
            <div fsMessageContent>
              <div fsBubble variant="primary">Can we start with the glass earlier?</div>
            </div>
          </article>
          <div fsText style="line-height: 1.8">
            @for (row of ANSWER; track row[1]) {
              <span>
                {{ row[0] }}&ngsp;
                <button
                  fsButton
                  size="xs"
                  variant="outline"
                  [attr.aria-label]="
                    '' + (row[1] + 1) + ', source: ' + SOURCES[row[1]]!.title
                  "
                  [fsTrigger]="popover"
                >
                  {{ row[1] + 1 }}
                </button>
                <fs-popover #popover [title]="SOURCES[row[1]]!.title" arrow>
                  <p fsText style="max-inline-size: 260px">
                    {{ SOURCES[row[1]]!.text }}
                  </p>
                </fs-popover>
                .&ngsp;
              </span>
            }
          </div>
          <ul fsItemList divided aria-label="Sources">
            @for (row of SOURCES; track row.title; let i = $index) {
              <li>
                <div fsItem size="xs">
                  <div fsItemMedia>
                    <span fsBadge size="sm">{{ i + 1 }}</span>
                  </div>
                  <div fsItemContent>
                    <div fsItemTitle>{{ row.title }}</div>
                    <p fsItemDescription>{{ row.text }}</p>
                  </div>
                </div>
              </li>
            }
          </ul>
          <div fsStack direction="row" [gap]="2" align="center" wrap>
            <fs-toggle-group
              label="Did it help?"
              size="sm"
              [items]="HELPED"
              [value]="helped()"
              (valueChange)="
                helped.set($event);
                $event.length && toast('Thank you. It makes the next answer better.')
              "
              variant="outline"
            />
            <button fsCopyButton size="sm" showLabel [value]="value"></button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class AnswerSources {
  protected readonly ANSWER = ANSWER;
  protected readonly SOURCES = SOURCES;
  protected readonly HELPED = HELPED;
  protected readonly toast = toast;
  protected readonly helped = signal<readonly string[]>([]);
  protected readonly value = ANSWER.map(([text, i]) => `${text} [${i + 1}].`).join(' ');
}
