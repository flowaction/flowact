import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyTitle,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  SearchInput,
  Stack,
  ToggleGroup,
} from '@flowact/ui-angular';

const THINGS = [
  { name: 'Greenhouse retrofit', kind: 'Project' },
  { name: 'Glass, 120 x 80', kind: 'Part' },
  { name: 'Install the glass', kind: 'Task' },
  { name: 'Porto Glass', kind: 'Company' },
  { name: 'Pump, 40 W', kind: 'Part' },
];
const KINDS = ['All', 'Project', 'Task', 'Part'].map((value) => ({
  value,
  label: value,
}));
/** How many letters have to change to get from `a` to `b`. */
function far(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++)
    row = row.reduce<number[]>(
      (next, up, j) => (
        next.push(
          j
            ? Math.min(
                up + 1,
                next[j - 1]! + 1,
                row[j - 1]! + Number(a[i - 1] !== b[j - 1])
              )
            : i
        ),
        next
      ),
      []
    );
  return row[b.length]!;
}
const WORDS = [
  ...new Set(
    THINGS.flatMap(({ name }) => name.toLowerCase().match(/[a-z]{3,}/g) ?? [])
  ),
];

/** A search that finds nothing, and three ways on: another spelling, fewer filters, or make it. */
@Component({
  selector: 'app-no-result',
  imports: [
    Badge,
    Button,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyTitle,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    SearchInput,
    Stack,
    ToggleGroup,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 560px; margin-inline: auto">
      <fs-search-input
        [(value)]="word"
        [aria]="{ 'aria-label': 'Search everything' }"
      />
      <fs-toggle-group
        label="Kind"
        size="sm"
        [items]="KINDS"
        [value]="[kind()]"
        (valueChange)="onChange($event)"
        variant="segmented"
        [emptiable]="false"
        style="align-self: start"
      />
      @if (found().length) {
        <ul fsItemList divided aria-label="Found">
          @for (row of found(); track row.name) {
            <li>
              <div fsItem size="sm">
                <div fsItemContent>
                  <div fsItemTitle>{{ row.name }}</div>
                </div>
                <div fsItemActions>
                  <span fsBadge size="sm">{{ row.kind }}</span>
                </div>
              </div>
            </li>
          }
        </ul>
      } @else {
        <div fsEmpty style="margin-inline: auto">
          <div fsEmptyTitle>Nothing for {{ word() }}</div>
          <div fsEmptyDescription>
            {{
              fits().length
                ? 'There ' +
                  (fits().length === 1 ? 'is one' : 'are ' + fits().length) +
                  ' among the other kinds.'
                : 'Look at the spelling, or make it.'
            }}
          </div>
          <div fsEmptyActions style="flex-wrap: wrap; justify-content: center">
            @if (fits().length > 0) {
              <button fsButton (press)="kind.set('All')">Search all kinds</button>
            }
            @if (!fits().length && near()[0] <= 2) {
              <button fsButton variant="primary" (press)="word.set(near()[1])">
                Search for {{ near()[1] }}
              </button>
            }
            <button fsButton (press)="makeATask()">Make a task {{ word() }}</button>
          </div>
        </div>
      }
    </div>
  `,
})
export class NoResult {
  protected readonly KINDS = KINDS;
  protected readonly word = signal('gluss');
  protected readonly kind = signal('Task');
  protected readonly made = signal<readonly { name: string; kind: string }[]>([]);
  protected readonly look = computed(() => this.word().trim().toLowerCase());
  protected readonly fits = computed(() =>
    [...THINGS, ...this.made()].filter(({ name }) =>
      name.toLowerCase().includes(this.look())
    )
  );
  protected readonly found = computed(() =>
    this.fits().filter((one) => this.kind() === 'All' || one.kind === this.kind())
  );
  protected readonly near = computed(
    () =>
      WORDS.map((is) => [far(this.look(), is), is] as const).sort(
        (a, b) => a[0] - b[0]
      )[0]!
  );
  protected readonly onChange = ([next]: string[]) => {
    if (next) this.kind.set(next);
  };
  protected readonly makeATask = () => {
    this.made.set([...this.made(), { name: this.word().trim(), kind: 'Task' }]);
    this.kind.set('Task');
  };
}
