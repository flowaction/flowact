import { Component, computed, signal } from '@angular/core';
import {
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
    box: 'In',
    who: 'Porto Glass',
    title: 'Your delivery',
    text: 'The glass leaves on Monday and is with you on Tuesday before noon.',
  },
  {
    id: 2,
    box: 'In',
    who: 'Clara Mendes',
    title: 'The door',
    text: 'Can the door open to the garden instead?',
  },
  {
    id: 3,
    box: 'Sent',
    who: 'City of Lisbon',
    title: 'Permit 4410',
    text: 'Here is the plan you asked for, with the new roof.',
  },
  {
    id: 4,
    box: 'Kept',
    who: 'Ruth Okafor',
    title: 'The valve',
    text: 'It comes on Thursday. I can connect it the same day.',
  },
];
const BOXES = ['In', 'Sent', 'Kept'];

/** Folders, a list, and what you read, side by side. Each border can be dragged. */
@Component({
  selector: 'app-three-panes',
  imports: [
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
    <fs-scroll-area label="Letters">
      <div style="block-size: 380px; min-inline-size: 640px">
        <div fsResizable [defaultSizes]="[20, 32, 48]" style="block-size: 100%">
          <div fsResizablePanel [minSize]="15">
            <ul fsItemList aria-label="Folders">
              @for (name of BOXES; track name) {
                <li>
                  <button
                    fsItem
                    type="button"
                    size="sm"
                    [attr.aria-current]="name === box()"
                    (click)="box.set(name)"
                    style="inline-size: 100%"
                    [style.background]="
                      name === box() ? 'var(--fs-item-active-bg)' : 'transparent'
                    "
                  >
                    <div fsItemContent>
                      <div fsItemTitle>{{ name }}</div>
                    </div>
                    <div fsItemActions>
                      <p fsText size="sm" tone="muted">
                        {{ letters().filter((one) => one.box === name).length }}
                      </p>
                    </div>
                  </button>
                </li>
              }
            </ul>
          </div>
          <div fsResizableHandle label="Resize the folders"></div>
          <div fsResizablePanel [minSize]="24">
            @if (list().length) {
              <ul fsItemList aria-label="Letters">
                @for (one of list(); track one.id) {
                  <li>
                    <button
                      fsItem
                      type="button"
                      size="sm"
                      [attr.aria-current]="one === letter()"
                      (click)="id.set(one.id)"
                      style="inline-size: 100%"
                      [style.background]="
                        one === letter() ? 'var(--fs-item-active-bg)' : 'transparent'
                      "
                    >
                      <div fsItemContent>
                        <div fsItemTitle>{{ one.who }}</div>
                        <p fsItemDescription>{{ one.title }}</p>
                      </div>
                    </button>
                  </li>
                }
              </ul>
            } @else {
              <p fsText tone="muted" style="padding: 16px">Nothing here.</p>
            }
          </div>
          <div fsResizableHandle label="Resize the list"></div>
          <div fsResizablePanel [minSize]="30">
            @if (letter()) {
              <div fsStack [gap]="4" style="padding: 20px">
                <h3 fsHeading [size]="4">{{ letter()!.title }}</h3>
                <p fsText>{{ letter()!.text }}</p>
                <div fsStack direction="row" [gap]="2" wrap>
                  @for (
                    name of BOXES.filter((name) => name !== box() && name !== 'Sent');
                    track name
                  ) {
                    <button fsButton size="sm" (press)="moveTo(name)">
                      Move to {{ name }}
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        </div>
      </div>
    </fs-scroll-area>
  `,
})
export class ThreePanes {
  protected readonly BOXES = BOXES;
  protected readonly letters = signal(LETTERS);
  protected readonly box = signal('In');
  protected readonly id = signal(1);
  protected readonly list = computed(() =>
    this.letters().filter((one) => one.box === this.box())
  );
  protected readonly letter = computed(
    () => this.list().find((one) => one.id === this.id()) ?? this.list()[0]
  );
  protected readonly moveTo = (name: string) => {
    this.letters.set(
      this.letters().map((one) =>
        one === this.letter()! ? { ...one, box: name } : one
      )
    );
  };
}
