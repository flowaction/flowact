import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Column,
  Columns,
  Heading,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Progress,
  Stack,
  Switch,
  Text,
} from '@flowact/ui-angular';

const MOVES = [
  { id: 1, what: 'Repair at Pier 3', from: 'Kenji Arai', to: 'Lena Voss', hours: 12 },
  { id: 2, what: 'New frames, east', from: 'Ola Berg', to: 'Tomas Berg', hours: 8 },
  { id: 3, what: 'Order the lamps', from: 'Kenji Arai', to: 'Ines Moreau', hours: 6 },
];
const LOAD: Readonly<Record<string, number>> = {
  'Kenji Arai': 52,
  'Ola Berg': 48,
  'Lena Voss': 20,
  'Tomas Berg': 30,
  'Ines Moreau': 32,
};

/** Proposed moves that take the load off people. Take each one or leave it. */
@Component({
  selector: 'app-auto-level',
  imports: [
    Button,
    Column,
    Columns,
    Heading,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Progress,
    Stack,
    Switch,
    Text,
  ],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 2 }" [gap]="5">
      <div fsColumn>
        <div fsStack [gap]="3">
          <h3 fsHeading [size]="4">Three moves</h3>
          <ul fsItemList divided>
            @for (row of MOVES; track row.id) {
              <li>
                <div fsItem size="sm">
                  <div fsItemContent>
                    <div fsItemTitle>{{ row.what }}, {{ row.hours }} hours</div>
                    <p fsItemDescription>From {{ row.from }} to {{ row.to }}</p>
                  </div>
                  <div fsItemActions>
                    <fs-switch
                      [disabled]="done()"
                      [checked]="taken().includes(row.id)"
                      (checkedChange)="move(row.id, $event)"
                      [aria]="{ 'aria-label': 'Move ' + row.what }"
                    />
                  </div>
                </div>
              </li>
            }
          </ul>
          <div fsStack direction="row" [gap]="2" justify="end">
            @if (done()) {
              <button fsButton (press)="done.set(false)">Undo</button>
            } @else {
              <button
                fsButton
                variant="primary"
                [disabled]="!taken().length"
                (press)="done.set(true)"
              >
                Move {{ taken().length }}
              </button>
            }
          </div>
        </div>
      </div>
      <div fsColumn>
        <div fsStack [gap]="3">
          <p fsText role="status" weight="medium">
            {{ done() ? 'Moved. ' : ''
            }}{{
              over()
                ? '' +
                  over() +
                  ' ' +
                  (over() === 1 ? 'person has' : 'people have') +
                  ' too much'
                : 'Nobody has too much'
            }}
          </p>
          @for (row of rows; track row[0]) {
            @let next = after(row[0]);
            <div fsStack [gap]="1">
              <div fsStack direction="row" justify="between">
                <p fsText size="sm">{{ row[0] }}</p>
                <p fsText size="sm" tone="muted">
                  {{
                    next === row[1]
                      ? '' + row[1] + ' hours'
                      : '' + row[1] + ', then ' + next + ' hours'
                  }}
                </p>
              </div>
              <fs-progress
                label="Hours of {{ row[0] }}"
                hideLabel
                size="sm"
                [value]="hoursOfValue(next)"
                [max]="56"
                [tone]="next > 40 ? 'danger' : 'primary'"
              />
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class AutoLevel {
  protected readonly MOVES = MOVES;
  protected readonly taken = signal<readonly number[]>([1, 2, 3]);
  protected readonly done = signal(false);
  protected readonly after = (who: string) =>
    LOAD[who]! +
    MOVES.filter(({ id }) => this.taken().includes(id)).reduce(
      (sum, one) =>
        sum + (one.to === who ? one.hours : one.from === who ? -one.hours : 0),
      0
    );
  protected readonly over = computed(
    () => Object.keys(LOAD).filter((who) => this.after(who) > 40).length
  );
  protected readonly move = (id: number, on: boolean) => {
    this.taken.set(
      on ? [...this.taken(), id] : this.taken().filter((one) => one !== id)
    );
  };
  protected readonly rows = Object.entries(LOAD);
  protected readonly hoursOfValue = (next: number) => Math.min(next, 56);
}
