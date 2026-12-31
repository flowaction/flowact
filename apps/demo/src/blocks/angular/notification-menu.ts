import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Button,
  Indicator,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Popover,
  Stack,
  Switch,
  Text,
  Trigger,
} from '@flowact/ui-angular';

const NEWS = [
  { id: 1, who: 'Hana Seo', text: 'gave you Install the glass', when: '5 minutes ago' },
  {
    id: 2,
    who: 'Ola Berg',
    text: 'wrote in Delivery of the glass',
    when: 'An hour ago',
  },
  {
    id: 3,
    who: 'Ruth Okafor',
    text: 'moved Connect the heating to Thursday',
    when: 'Yesterday',
  },
  { id: 4, who: 'Ines Moreau', text: 'joined the project', when: 'Monday' },
];

/** The bell of an app: how much is new, the news itself, and one press to have read it all. */
@Component({
  selector: 'app-notification-menu',
  imports: [
    Avatar,
    Button,
    Indicator,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Popover,
    Stack,
    Switch,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack direction="row" [gap]="3" align="center" justify="between">
      <p fsText weight="medium">Greenhouse retrofit</p>
      <fs-indicator [count]="fresh().length" label="{{ fresh().length }} new">
        <button fsButton label="News" [fsTrigger]="popover">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path
              d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9M10 20a2 2 0 0 0 4 0"
            />
          </svg>
        </button>
        <fs-popover #popover title="News" align="end">
          <div fsStack [gap]="3" style="inline-size: min(360px, 80vw)">
            <div fsStack direction="row" [gap]="3" align="center" justify="between">
              <fs-switch label="Only new" size="sm" [(checked)]="only" />
              <button
                fsButton
                size="sm"
                variant="ghost"
                [disabled]="!fresh().length"
                (press)="fresh.set([])"
              >
                I read them all
              </button>
            </div>
            @if (shown().length) {
              <ul fsItemList divided>
                @for (row of shown(); track row.id) {
                  <li>
                    <div fsItem size="sm">
                      <div fsItemMedia>
                        <fs-avatar [name]="row.who" size="sm" decorative />
                      </div>
                      <div fsItemContent>
                        <div fsItemTitle style="white-space: normal">
                          {{ row.who }} {{ row.text }}
                        </div>
                        <p fsItemDescription>{{ row.when }}</p>
                      </div>
                      @if (fresh().includes(row.id)) {
                        <div fsItemActions>
                          <button
                            fsButton
                            size="xs"
                            (press)="fresh.set(fresh().filter((one) => one !== row.id))"
                            [attr.aria-label]="'I read: ' + row.who + ' ' + row.text"
                          >
                            Read
                          </button>
                        </div>
                      }
                    </div>
                  </li>
                }
              </ul>
            } @else {
              <p fsText tone="muted">Nothing new.</p>
            }
          </div>
        </fs-popover>
      </fs-indicator>
    </div>
  `,
})
export class NotificationMenu {
  protected readonly fresh = signal<readonly number[]>([1, 2, 3]);
  protected readonly only = signal(false);
  protected readonly shown = computed(() =>
    NEWS.filter(({ id }) => !this.only() || this.fresh().includes(id))
  );
}
