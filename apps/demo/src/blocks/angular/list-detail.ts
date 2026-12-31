import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Button,
  Heading,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Resizable,
  ResizableHandle,
  ResizablePanel,
  ScrollArea,
  Stack,
  Text,
} from '@flowact/ui-angular';

const LETTERS = [
  {
    id: 1,
    who: 'Porto Glass',
    title: 'Your delivery',
    when: '09:12',
    text: 'The glass leaves on Monday and is with you on Tuesday before noon. Someone has to sign for it.',
  },
  {
    id: 2,
    who: 'Clara Mendes',
    title: 'A question about the door',
    when: '08:40',
    text: 'Can the door open to the garden instead? I would like to decide before you order the frame.',
  },
  {
    id: 3,
    who: 'City of Lisbon',
    title: 'Permit 4410',
    when: 'Yesterday',
    text: 'Your permit is valid until the end of June. Keep a copy at the site.',
  },
  {
    id: 4,
    who: 'Ola Berg',
    title: 'Old frames',
    when: 'Yesterday',
    text: 'Three of five are out. The last two need a second pair of hands.',
  },
  {
    id: 5,
    who: 'Ruth Okafor',
    title: 'The valve',
    when: 'Monday',
    text: 'It comes on Thursday. I can connect the heating the same day.',
  },
];

/** A list on one side and what you chose on the other, with a border you can drag. */
@Component({
  selector: 'app-list-detail',
  imports: [
    Avatar,
    Badge,
    Button,
    Heading,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Resizable,
    ResizableHandle,
    ResizablePanel,
    ScrollArea,
    Stack,
    Text,
  ],
  template: `
    <div style="height: 420px">
      <div fsResizable [defaultSizes]="[42, 58]" style="block-size: 100%">
        <div fsResizablePanel [minSize]="30" [maxSize]="60">
          <fs-scroll-area label="Messages" style="block-size: 100%">
            <ul fsItemList>
              @for (one of LETTERS; track one.id) {
                <li>
                  <button
                    fsItem
                    size="sm"
                    type="button"
                    [attr.aria-current]="one.id === id()"
                    (click)="open(one.id)"
                    style="inline-size: 100%"
                    [style.background]="
                      one.id === id() ? 'var(--fs-item-active-bg)' : 'transparent'
                    "
                  >
                    <div fsItemContent>
                      <div
                        fsItemTitle
                        [style.font-weight]="read().includes(one.id) ? 400 : 700"
                      >
                        {{ one.who }}
                      </div>
                      <p fsItemDescription>{{ one.title }}</p>
                    </div>
                    @if (!read().includes(one.id)) {
                      <div fsItemActions><span fsBadge size="sm">New</span></div>
                    }
                  </button>
                </li>
              }
            </ul>
          </fs-scroll-area>
        </div>
        <div fsResizableHandle label="Resize the list" grip></div>
        <div fsResizablePanel [minSize]="40">
          <div fsStack [gap]="4" style="padding: 20px">
            <div fsStack direction="row" [gap]="3" align="center">
              <fs-avatar [name]="letter().who" decorative />
              <div fsStack [gap]="0" style="min-inline-size: 0">
                <h3 fsHeading [size]="4">{{ letter().title }}</h3>
                <p fsText tone="muted" size="sm">
                  {{ letter().who }}, {{ letter().when }}
                </p>
              </div>
            </div>
            <p fsText>{{ letter().text }}</p>
            <div fsStack direction="row" [gap]="2" wrap>
              <button
                fsButton
                size="sm"
                (press)="read.set(read().filter((one) => one !== id()))"
              >
                Mark as new
              </button>
              <button
                fsButton
                size="sm"
                variant="ghost"
                [disabled]="id() === LETTERS.length"
                (press)="open(id() + 1)"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ListDetail {
  protected readonly LETTERS = LETTERS;
  protected readonly id = signal(2);
  protected readonly read = signal<readonly number[]>([2, 3, 5]);
  protected readonly letter = computed(() =>
    LETTERS.find((one) => one.id === this.id())!
  );
  protected readonly open = (next: number) => {
    this.id.set(next);
    this.read.set([...new Set([...this.read(), next])]);
  };
}
