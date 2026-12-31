import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DropdownMenu,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Trigger,
  type MenuEntry,
} from '@flowact/ui-angular';

const LATE = [
  { id: 1, name: 'Old mill valves', who: 'Ruth Okafor', days: 9 },
  { id: 2, name: 'Pier 3 drawings', who: 'Ola Berg', days: 4 },
  { id: 3, name: 'Order the door', who: 'Kenji Arai', days: 2 },
  { id: 4, name: 'Send the permit', who: 'Hana Seo', days: 1 },
];

/** What is late, by how much, and one press to ask or to give it a new day. */
@Component({
  selector: 'app-late-work',
  imports: [
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    DropdownMenu,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Trigger,
  ],
  template: `
    <div fsCard style="max-inline-size: 680px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>Late work</h3>
        <p fsCardDescription role="status">
          {{
            left().length
              ? '' +
                left().length +
                ' tasks, ' +
                left().reduce((sum, one) => sum + one.days, 0) +
                ' days in all'
              : 'Nothing is late'
          }}
        </p>
      </div>
      <div fsCardContent>
        <ul fsItemList divided>
          @for (row of LATE; track row.id) {
            <li>
              <div fsItem size="sm" style="flex-wrap: wrap">
                <div fsItemContent style="flex: 1 1 180px">
                  <div fsItemTitle>{{ row.name }}</div>
                  <p fsItemDescription>{{ row.who }}</p>
                </div>
                <div fsItemActions>
                  @if (moved()[row.id]) {
                    <span fsBadge tone="success">New day: {{ moved()[row.id] }}</span>
                  } @else {
                    <span fsBadge [tone]="row.days > 3 ? 'danger' : 'warning'">
                      {{ row.days }} {{ row.days === 1 ? 'day' : 'days' }}
                    </span>
                    <button
                      fsButton
                      size="sm"
                      [disabled]="asked().includes(row.id)"
                      [attr.aria-label]="
                        '' +
                        (asked().includes(row.id) ? 'Asked' : 'Ask') +
                        ': ' +
                        row.who +
                        ' about ' +
                        row.name
                      "
                      (press)="onPress(row.id)"
                    >
                      {{ asked().includes(row.id) ? 'Asked' : 'Ask' }}
                    </button>
                    <button
                      fsButton
                      size="sm"
                      [attr.aria-label]="'New day for ' + row.name"
                      [fsTrigger]="menu"
                    >
                      New day
                    </button>
                    <fs-dropdown-menu
                      #menu
                      align="end"
                      [items]="items"
                      (select)="onSelect(row.id, $event.value)"
                    />
                  }
                </div>
              </div>
            </li>
          }
        </ul>
      </div>
    </div>
  `,
})
export class LateWork {
  protected readonly LATE = LATE;
  protected readonly asked = signal<readonly number[]>([]);
  protected readonly moved = signal<Readonly<Record<number, string>>>({});
  protected readonly left = computed(() => LATE.filter(({ id }) => !this.moved()[id]));
  protected readonly onPress = (id: number) => {
    this.asked.set([...this.asked(), id]);
  };
  protected readonly items: readonly MenuEntry[] = [
    'Tomorrow',
    'Friday',
    'Next Monday',
  ].map((label) => ({ value: label, label }));
  protected readonly onSelect = (id: number, to: string) => {
    this.moved.set({ ...this.moved(), [id]: to });
  };
}
