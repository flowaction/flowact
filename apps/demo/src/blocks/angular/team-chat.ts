import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Bubble,
  Column,
  Columns,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Marker,
  Message,
  MessageAvatar,
  MessageContent,
  MessageHeader,
  MessageName,
  MessageScroller,
  MessageTime,
  PromptInput,
  Stack,
  type PromptMessage,
} from '@flowact/ui-angular';

interface Said {
  readonly who: string;
  readonly at: string;
  readonly text: string;
  readonly day?: string;
  readonly fresh?: boolean;
}
const FIRST: Readonly<Record<string, readonly Said[]>> = {
  Glass: [
    {
      who: 'Hana Seo',
      at: '09:12',
      day: 'Monday',
      text: 'Can the glass come a week earlier?',
    },
    { who: 'You', at: '09:30', text: 'I will ask Porto.' },
    {
      who: 'Kenji Arai',
      at: '08:05',
      day: 'Today',
      fresh: true,
      text: 'They can send it on Monday, for 180 euros more.',
    },
    { who: 'Hana Seo', at: '08:20', text: 'That is fine. Who signs for it?' },
  ],
  Heating: [
    {
      who: 'Ruth Okafor',
      at: '16:40',
      day: 'Monday',
      text: 'The valve comes on Thursday.',
    },
  ],
  Everyone: [
    {
      who: 'Ines Moreau',
      at: '10:00',
      day: 'Today',
      text: 'Good morning. I start on the lights next week.',
    },
  ],
};

/** Talk between people: channels with what is new, days between the messages, and where you stopped reading. */
@Component({
  selector: 'app-team-chat',
  imports: [
    Avatar,
    Badge,
    Bubble,
    Column,
    Columns,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Marker,
    Message,
    MessageAvatar,
    MessageContent,
    MessageHeader,
    MessageName,
    MessageScroller,
    MessageTime,
    PromptInput,
    Stack,
  ],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 3 }" [gap]="4">
      <div fsColumn>
        <ul fsItemList>
          @for (row of rows(); track row[0]) {
            <li>
              <button
                fsItem
                type="button"
                size="sm"
                [attr.aria-current]="row[0] === room()"
                (click)="open(row[0])"
                style="inline-size: 100%"
                [style.background]="
                  row[0] === room() ? 'var(--fs-item-active-bg)' : 'transparent'
                "
              >
                <div fsItemContent>
                  <div fsItemTitle>{{ row[0] }}</div>
                  <p
                    fsItemDescription
                    style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap"
                  >
                    {{ row[1].at(-1)!.text }}
                  </p>
                </div>
                @if (!!fresh()[row[0]]) {
                  <div fsItemActions>
                    <span fsBadge size="sm" tone="primary">
                      {{ fresh()[row[0]] }} new
                    </span>
                  </div>
                }
              </button>
            </li>
          }
        </ul>
      </div>
      <div fsColumn [span]="{ base: 1, md: 2 }">
        <div fsStack [gap]="3">
          <div style="display: grid; block-size: 320px">
            @for (key of [room()]; track key) {
              <fs-message-scroller [messages]="{ label: 'Messages in ' + room() }">
                @for (row of said()[room()]!; track $index; let i = $index) {
                  @if (row.day) {
                    <div fsMarker>{{ row.day }}</div>
                  }
                  @if (row.fresh) {
                    <div fsMarker tone="danger">New since you were here</div>
                  }
                  <article fsMessage [side]="row.who === 'You' ? 'end' : 'start'">
                    @if (row.who !== 'You') {
                      <div fsMessageAvatar>
                        <fs-avatar [name]="row.who" size="sm" decorative />
                      </div>
                    }
                    <div fsMessageContent>
                      <div fsMessageHeader>
                        <span fsMessageName>{{ row.who }}</span>
                        <time fsMessageTime>{{ row.at }}</time>
                      </div>
                      <div
                        fsBubble
                        [variant]="row.who === 'You' ? variantOf : undefined"
                      >
                        {{ row.text }}
                      </div>
                    </div>
                  </article>
                }
              </fs-message-scroller>
            }
          </div>
          <fs-prompt-input
            label="Message to {{ room() }}"
            placeholder="Write to {{ room() }}"
            [onSubmit]="submit"
          />
        </div>
      </div>
    </div>
  `,
})
export class TeamChat {
  protected readonly said = signal(FIRST);
  protected readonly room = signal('Glass');
  protected readonly fresh = signal<Readonly<Record<string, number>>>({ Everyone: 1 });
  protected readonly open = (name: string) => {
    this.room.set(name);
    this.fresh.set({ ...this.fresh(), [name]: 0 });
  };
  protected readonly rows = computed(() => Object.entries(this.said()));
  protected readonly variantOf = 'primary' as const;
  protected readonly submit = ({ text }: PromptMessage) => {
    this.said.set({
      ...this.said(),
      [this.room()]: [...this.said()[this.room()]!, { who: 'You', at: 'Now', text }],
    });
  };
}
