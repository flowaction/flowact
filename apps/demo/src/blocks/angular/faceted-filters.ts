import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  CheckboxGroup,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Popover,
  Stack,
  Tag,
  Text,
  Trigger,
} from '@flowact/ui-angular';
import { dayText, euros, type Order, ORDERS, TONE } from './orders.ts';

const FACETS = [
  { key: 'state', label: 'State', values: ['Open', 'Packed', 'Sent', 'Late'] },
  { key: 'region', label: 'Region', values: ['North', 'South', 'East'] },
] as const;
type Key = (typeof FACETS)[number]['key'];

/** Filters that say how many records stand behind each choice, and what is on right now. */
@Component({
  selector: 'app-faceted-filters',
  imports: [
    Badge,
    Button,
    CheckboxGroup,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Popover,
    Stack,
    Tag,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="2" align="center" wrap>
        @for (row of FACETS; track row.key) {
          <button fsButton [fsTrigger]="popover">
            {{ row.label }}
            @if (on()[row.key].length > 0) {
              <span fsBadge size="sm">{{ on()[row.key].length }}</span>
            }
          </button>
          <fs-popover #popover [title]="row.label">
            <fs-checkbox-group
              [label]="row.label"
              [items]="
                row.values.map((value) => ({
                  value,
                  label: value,
                  description:
                    '' +
                    ORDERS.filter(
                      (one) => one[row.key] === value && passes(one, row.key)
                    ).length +
                    ' orders',
                }))
              "
              [value]="on()[row.key]"
              (valueChange)="onChange(row.key, $event)"
            />
          </fs-popover>
        }
        @for (row of chosen(); track row.value) {
          <fs-tag
            [label]="row.value"
            removable
            (remove)="onRemove(row.key, row.value)"
          />
        }
        @if (chosen().length > 0) {
          <button fsButton variant="ghost" (press)="on.set({ state: [], region: [] })">
            Clear all
          </button>
        }
      </div>
      <p fsText tone="muted" size="sm" role="status">
        {{ found().length }} of {{ ORDERS.length }} orders
      </p>
      <ul fsItemList divided>
        @for (one of found().slice(0, 5); track one.id) {
          <li>
            <div fsItem size="sm">
              <div fsItemContent>
                <div fsItemTitle>{{ one.customer }}</div>
                <p fsItemDescription>
                  {{ one.id }}, {{ one.region }}, {{ dayText(one.day) }}
                </p>
              </div>
              <div fsItemActions>
                <span fsBadge size="sm" [tone]="TONE[one.state]">{{ one.state }}</span>
                <p fsText>{{ euros(one.sum) }}</p>
              </div>
            </div>
          </li>
        }
      </ul>
    </div>
  `,
})
export class FacetedFilters {
  protected readonly FACETS = FACETS;
  protected readonly ORDERS = ORDERS;
  protected readonly dayText = dayText;
  protected readonly TONE = TONE;
  protected readonly euros = euros;
  protected readonly on = signal<Readonly<Record<Key, readonly string[]>>>({
    state: ['Open', 'Late'],
    region: [],
  });
  protected readonly passes = (one: Order, but?: Key) =>
    FACETS.every(
      ({ key }) =>
        key === but || !this.on()[key].length || this.on()[key].includes(one[key])
    );
  protected readonly found = computed(() => ORDERS.filter((one) => this.passes(one)));
  protected readonly chosen = computed(() =>
    FACETS.flatMap(({ key }) => this.on()[key].map((value) => ({ key, value })))
  );
  protected readonly onChange = (key: 'region' | 'state', next: string[]) => {
    this.on.set({ ...this.on(), [key]: next });
  };
  protected readonly onRemove = (key: 'region' | 'state', value: string) => {
    this.on.set({ ...this.on(), [key]: this.on()[key].filter((one) => one !== value) });
  };
}
