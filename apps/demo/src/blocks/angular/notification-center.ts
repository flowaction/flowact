import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Button,
  Empty,
  EmptyTitle,
  Heading,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemMedia,
  ItemTitle,
  Stack,
  Switch,
  Tabs,
} from '@flowact/ui-angular';

const FIRST = [
  {
    id: 1,
    kind: 'Tasks',
    who: 'Hana Seo',
    text: 'gave you Install the glass',
    day: 'Today',
    fresh: true,
    later: false,
  },
  {
    id: 2,
    kind: 'Talk',
    who: 'Ola Berg',
    text: 'asked you about the old frames',
    day: 'Today',
    fresh: true,
    later: false,
  },
  {
    id: 3,
    kind: 'Tasks',
    who: 'Ruth Okafor',
    text: 'moved Connect the heating',
    day: 'Yesterday',
    fresh: false,
    later: false,
  },
  {
    id: 4,
    kind: 'Bills',
    who: 'Clara Mendes',
    text: 'paid invoice 014',
    day: 'Yesterday',
    fresh: true,
    later: false,
  },
];
const KINDS = ['All', 'Tasks', 'Talk', 'Bills'];

/** A page of everything that happened: by kind, by day, read or kept for later. */
@Component({
  selector: 'app-notification-center',
  imports: [
    Avatar,
    Button,
    Empty,
    EmptyTitle,
    Heading,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemMedia,
    ItemTitle,
    Stack,
    Switch,
    Tabs,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 680px; margin-inline: auto">
      <fs-tabs label="Kinds" [items]="kindsItems()" [(value)]="kind" />
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <fs-switch label="Kept for later" [(checked)]="later" />
        <button
          fsButton
          size="sm"
          variant="ghost"
          [disabled]="!fresh().length"
          (press)="put(fresh(), { fresh: false })"
        >
          I read these
        </button>
      </div>
      @if (shown().length) {
        @for (day of rows(); track day) {
          <div fsStack [gap]="2">
            <h3 fsHeading [size]="4">{{ day }}</h3>
            <ul fsItemList divided>
              @for (each of shown().filter((one) => one.day === day); track each.id) {
                <li>
                  <div fsItem size="sm" style="flex-wrap: wrap">
                    <div fsItemMedia>
                      <fs-avatar [name]="each.who" size="sm" decorative />
                    </div>
                    <div fsItemContent style="flex: 1 1 180px">
                      <div
                        fsItemTitle
                        style="white-space: normal"
                        [style.font-weight]="each.fresh ? 700 : 400"
                      >
                        {{ each.who }} {{ each.text }}
                      </div>
                    </div>
                    <div fsItemActions>
                      <button
                        fsButton
                        size="xs"
                        variant="ghost"
                        [attr.aria-label]="
                          '' +
                          (each.fresh ? 'Read' : 'Not read') +
                          ': ' +
                          each.who +
                          ' ' +
                          each.text
                        "
                        (press)="put([each.id], { fresh: !each.fresh })"
                      >
                        {{ each.fresh ? 'Read' : 'Not read' }}
                      </button>
                      <button
                        fsButton
                        size="xs"
                        [attr.aria-label]="
                          '' +
                          (later() ? 'Back' : 'Later') +
                          ': ' +
                          each.who +
                          ' ' +
                          each.text
                        "
                        (press)="put([each.id], { later: !later() })"
                      >
                        {{ later() ? 'Back' : 'Later' }}
                      </button>
                    </div>
                  </div>
                </li>
              }
            </ul>
          </div>
        }
      } @else {
        <div fsEmpty style="margin-inline: auto">
          <div fsEmptyTitle>{{ later() ? 'Nothing is kept' : 'Nothing new here' }}</div>
        </div>
      }
    </div>
  `,
})
export class NotificationCenter {
  protected readonly news = signal(FIRST);
  protected readonly kind = signal('All');
  protected readonly later = signal(false);
  protected readonly shown = computed(() =>
    this.news().filter(
      (one) =>
        one.later === this.later() &&
        (this.kind() === 'All' || one.kind === this.kind())
    )
  );
  protected readonly put = (
    ids: readonly number[],
    next: Partial<(typeof FIRST)[number]>
  ) => {
    this.news.set(
      this.news().map((one) => (ids.includes(one.id) ? { ...one, ...next } : one))
    );
  };
  protected readonly fresh = computed(() =>
    this.shown()
      .filter((one) => one.fresh)
      .map(({ id }) => id)
  );
  protected readonly kindsItems = computed(() =>
    KINDS.map((value) => ({
      value,
      label: value,
      count: this.news().filter(
        (one) => one.fresh && !one.later && (value === 'All' || one.kind === value)
      ).length,
    }))
  );
  protected readonly rows = computed(() => [
    ...new Set(this.shown().map((one) => one.day)),
  ]);
}
