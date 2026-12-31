import { Component, effect, signal } from '@angular/core';
import {
  Avatar,
  Button,
  Columns,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Skeleton,
  Stack,
  Stat,
  StatLabel,
  StatValue,
} from '@flowact/ui-angular';

const NUMBERS = [
  ['Tasks', '42'],
  ['Late', '3'],
  ['People', '5'],
];
const TASKS = [
  ['Install the glass', 'Kenji Arai', 'Jan 28'],
  ['Connect the heating', 'Ruth Okafor', 'Jan 26'],
  ['Hang the lights', 'Ines Moreau', 'Feb 2'],
] as const;

/** The shape of a page while its data is on the way, in the places the data will take. */
@Component({
  selector: 'app-page-skeleton',
  imports: [
    Avatar,
    Button,
    Columns,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Skeleton,
    Stack,
    Stat,
    StatLabel,
    StatValue,
  ],
  template: `
    <div
      fsStack
      [gap]="5"
      role="region"
      aria-label="Project"
      [attr.aria-busy]="!here()"
    >
      <div fsColumns [columns]="3" [gap]="4">
        @for (row of NUMBERS; track row[0]) {
          <dl fsStat>
            <dt fsStatLabel>{{ row[0] }}</dt>
            <dd fsStatValue>
              @if (here()) {
                {{ row[1] }}
              } @else {
                <div fsSkeleton style="inline-size: 56px"></div>
              }
            </dd>
          </dl>
        }
      </div>
      <ul fsItemList divided>
        @for (row of TASKS; track row[0]) {
          <li>
            <div fsItem size="sm">
              <div fsItemMedia>
                @if (here()) {
                  <fs-avatar [name]="row[1]" size="md" decorative />
                } @else {
                  <div fsSkeleton shape="circle"></div>
                }
              </div>
              <div fsItemContent>
                @if (here()) {
                  <div fsItemTitle>{{ row[0] }}</div>
                  <p fsItemDescription>{{ row[1] }}</p>
                } @else {
                  <div fsStack [gap]="2">
                    <div fsSkeleton style="inline-size: 55%"></div>
                    <div fsSkeleton style="inline-size: 30%"></div>
                  </div>
                }
              </div>
              <div fsItemActions>
                @if (here()) {
                  {{ row[2] }}
                } @else {
                  <div fsSkeleton style="inline-size: 44px"></div>
                }
              </div>
            </div>
          </li>
        }
      </ul>
      <div fsStack direction="row">
        <button fsButton [disabled]="!here()" (press)="here.set(false)">
          Load it again
        </button>
      </div>
    </div>
  `,
})
export class PageSkeleton {
  protected readonly NUMBERS = NUMBERS;
  protected readonly TASKS = TASKS;
  protected readonly here = signal(false);

  constructor() {
    effect((onCleanup) => {
      if (this.here()) return;
      const timer = setTimeout(() => {
        this.here.set(true);
      }, 2500);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
