import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  Column,
  Columns,
  DropdownMenu,
  Stack,
  Stat,
  StatLabel,
  StatValue,
  Text,
  Trigger,
  type MenuEntry,
} from '@flowact/ui-angular';

const CARDS = {
  sales: ['Sales', '€11,352'],
  orders: ['Orders', '24'],
  late: ['Late', '5'],
  hours: ['Hours', '182'],
  people: ['People', '18'],
} as const;
type Id = keyof typeof CARDS;
interface Place {
  readonly id: Id;
  readonly wide: boolean;
}
const FIRST: readonly Place[] = [
  { id: 'sales', wide: true },
  { id: 'orders', wide: false },
  { id: 'late', wide: false },
  { id: 'hours', wide: true },
];

/** Put together a page of numbers: add a card, change its width, move it, or take it out. */
@Component({
  selector: 'app-dashboard-editor',
  imports: [
    Button,
    Card,
    CardContent,
    Column,
    Columns,
    DropdownMenu,
    Stack,
    Stat,
    StatLabel,
    StatValue,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="4">
      <div fsStack direction="row" [gap]="2" align="center" justify="end" wrap>
        <p fsText role="status" size="sm" tone="muted" style="margin-inline-end: auto">
          {{ places().length }} cards
        </p>
        @if (edit()) {
          <button fsButton size="sm" [disabled]="!rest().length" [fsTrigger]="menu">
            Add a card
          </button>
          <fs-dropdown-menu
            #menu
            align="end"
            [items]="items()"
            (select)="onSelect($event.value)"
          />
        }
        <button
          fsButton
          size="sm"
          [variant]="edit() ? 'primary' : 'outline'"
          (press)="edit.set(!edit())"
        >
          {{ edit() ? 'Done' : 'Change the page' }}
        </button>
      </div>
      <div fsColumns [columns]="{ base: 1, sm: 2, lg: 4 }" [gap]="3">
        @for (row of places(); track row.id; let i = $index) {
          @let each = CARDS[row.id];
          <div fsColumn [span]="{ base: 1, sm: row.wide ? 2 : 1 }">
            <div
              fsCard
              style="block-size: 100%"
              [style.border-style]="edit() ? 'dashed' : null"
            >
              <div fsCardContent>
                <div fsStack [gap]="3">
                  <dl fsStat>
                    <dt fsStatLabel>{{ each[0] }}</dt>
                    <dd fsStatValue>{{ each[1] }}</dd>
                  </dl>
                  @if (edit()) {
                    <div fsStack direction="row" [gap]="1" wrap>
                      <button
                        fsButton
                        size="xs"
                        [disabled]="!i"
                        [attr.aria-label]="'Back: ' + each[0]"
                        (press)="move(i, -1)"
                      >
                        Back
                      </button>
                      <button
                        fsButton
                        size="xs"
                        [disabled]="i === places().length - 1"
                        [attr.aria-label]="'On: ' + each[0]"
                        (press)="move(i, 1)"
                      >
                        On
                      </button>
                      <button
                        fsButton
                        size="xs"
                        [attr.aria-label]="
                          '' + (row.wide ? 'Narrow' : 'Wide') + ': ' + each[0]
                        "
                        (press)="
                          places.set(
                            places().map((one) =>
                              one.id === row.id ? { id: row.id, wide: !row.wide } : one
                            )
                          )
                        "
                      >
                        {{ row.wide ? 'Narrow' : 'Wide' }}
                      </button>
                      <button
                        fsButton
                        size="xs"
                        variant="ghost"
                        [attr.aria-label]="'Take out ' + each[0]"
                        (press)="
                          places.set(places().filter((one) => one.id !== row.id))
                        "
                      >
                        Take out
                      </button>
                    </div>
                  }
                </div>
              </div>
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class DashboardEditor {
  protected readonly CARDS = CARDS;
  protected readonly places = signal(FIRST);
  protected readonly edit = signal(true);
  protected readonly rest = computed(() =>
    (Object.keys(CARDS) as Id[]).filter(
      (id) => !this.places().some((one) => one.id === id)
    )
  );
  protected readonly move = (i: number, by: number) => {
    const next = [...this.places()];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    this.places.set(next);
  };
  protected readonly items = computed<readonly MenuEntry[]>(() =>
    this.rest().map((id) => ({ value: id, label: CARDS[id][0] }))
  );
  protected readonly onSelect = (id: string) => {
    this.places.set([...this.places(), { id: id as Id, wide: false }]);
  };
}
