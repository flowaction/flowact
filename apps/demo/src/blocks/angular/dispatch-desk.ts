import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Button,
  Column,
  Columns,
  Heading,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Stack,
} from '@flowact/ui-angular';

const JOBS = [
  { id: 1, name: 'Leak in the cellar', place: 'Alfama', hours: 2, hurry: true },
  { id: 2, name: 'Window does not close', place: 'Belem', hours: 1, hurry: false },
  { id: 3, name: 'No light in the hall', place: 'Alfama', hours: 1, hurry: false },
  { id: 4, name: 'Door is stuck', place: 'Graca', hours: 1, hurry: true },
];
const PEOPLE = [
  { name: 'Ruth Okafor', place: 'Alfama', free: 3 },
  { name: 'Ines Moreau', place: 'Graca', free: 2 },
  { name: 'Kenji Arai', place: 'Belem', free: 1 },
];

/** Calls of the day beside the people who can go. Give each one to somebody near. */
@Component({
  selector: 'app-dispatch-desk',
  imports: [
    Avatar,
    Badge,
    Button,
    Column,
    Columns,
    Heading,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Stack,
  ],
  template: `
    <div fsColumns [columns]="{ base: 1, sm: 2 }" [gap]="4">
      <div fsColumn>
        <div fsStack [gap]="2">
          <h3 fsHeading [size]="4">
            {{
              waiting().length
                ? '' + waiting().length + ' calls wait'
                : 'Every call has somebody'
            }}
          </h3>
          <ul fsItemList>
            @for (row of JOBS; track row.id) {
              <li>
                <button
                  fsItem
                  type="button"
                  size="sm"
                  [attr.aria-current]="row.id === at()"
                  (click)="at.set(row.id)"
                  style="inline-size: 100%"
                  [style.background]="
                    row.id === at() ? 'var(--fs-item-active-bg)' : 'transparent'
                  "
                >
                  <div fsItemContent>
                    <div fsItemTitle>{{ row.name }}</div>
                    <p fsItemDescription>
                      {{ row.place }}, {{ row.hours }}
                      {{ row.hours === 1 ? 'hour' : 'hours' }}
                    </p>
                  </div>
                  <div fsItemActions>
                    @if (given()[row.id]) {
                      <span fsBadge size="sm" tone="success">
                        {{ given()[row.id] }}
                      </span>
                    } @else if (row.hurry) {
                      <span fsBadge size="sm" tone="danger">Now</span>
                    }
                  </div>
                </button>
              </li>
            }
          </ul>
        </div>
      </div>
      <div fsColumn>
        <div fsStack [gap]="2">
          <h3 fsHeading [size]="4">Who can go to {{ job().place }}?</h3>
          <ul fsItemList>
            @for (row of people(); track row.name) {
              <li>
                <div fsItem size="sm">
                  <div fsItemMedia>
                    <fs-avatar [name]="row.name" size="sm" decorative />
                  </div>
                  <div fsItemContent>
                    <div fsItemTitle>{{ row.name }}</div>
                    <p fsItemDescription>
                      {{
                        row.place === job().place ? 'There already' : 'In ' + row.place
                      }}, {{ left(row.name) }}
                      {{ left(row.name) === 1 ? 'hour' : 'hours' }} free
                    </p>
                  </div>
                  <div fsItemActions>
                    @if (given()[at()] === row.name) {
                      <button
                        fsButton
                        size="sm"
                        [attr.aria-label]="'Take it back from ' + row.name"
                        (press)="takeItBack()"
                      >
                        Take it back
                      </button>
                    } @else {
                      <button
                        fsButton
                        size="sm"
                        [variant]="row.place === job().place ? 'primary' : 'outline'"
                        [disabled]="!!given()[at()] || left(row.name) < job().hours"
                        [attr.aria-label]="'Send ' + row.name"
                        (press)="give(row.name)"
                      >
                        Send
                      </button>
                    }
                  </div>
                </div>
              </li>
            }
          </ul>
        </div>
      </div>
    </div>
  `,
})
export class DispatchDesk {
  protected readonly JOBS = JOBS;
  protected readonly given = signal<Readonly<Record<number, string>>>({});
  protected readonly at = signal(1);
  protected readonly job = computed(() => JOBS.find(({ id }) => id === this.at())!);
  protected readonly left = (who: string) =>
    PEOPLE.find(({ name }) => name === who)!.free -
    JOBS.reduce((sum, one) => sum + (this.given()[one.id] === who ? one.hours : 0), 0);
  protected readonly waiting = computed(() =>
    JOBS.filter(({ id }) => !this.given()[id])
  );
  protected readonly give = (who: string) => {
    const next = { ...this.given(), [this.at()]: who };
    this.given.set(next);
    this.at.set(JOBS.find(({ id }) => !next[id])?.id ?? this.at());
  };
  protected readonly people = computed(() =>
    [...PEOPLE].sort(
      (a, b) =>
        Number(b.place === this.job().place) - Number(a.place === this.job().place)
    )
  );
  protected readonly takeItBack = () => {
    const { [this.at()]: _, ...rest } = this.given();
    this.given.set(rest);
  };
}
