import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Button,
  Combobox,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  NumberInput,
  Popover,
  Stack,
  Text,
  toast,
  Trigger,
} from '@flowact/ui-angular';
import { nameOf, PEOPLE } from './plan.ts';

const BUSY: Readonly<Record<string, number>> = {
  hana: 40,
  ola: 100,
  kenji: 20,
  ruth: 60,
  ines: 0,
};

/** Gives a task to people, with the share of the day each of them has for it. */
@Component({
  selector: 'app-assignment-picker',
  imports: [
    Avatar,
    Badge,
    Button,
    Combobox,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    NumberInput,
    Popover,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    <div fsItem variant="outline">
      <div fsItemContent>
        <div fsItemTitle>Install the glass</div>
        <p fsItemDescription>Jan 21 to Jan 28, 6 days</p>
      </div>
      <div fsItemActions>
        <button fsButton [fsTrigger]="popover">
          {{
            given().length
              ? '' +
                (given().length === 1
                  ? nameOf(given()[0]!.who)
                  : '' + given().length + ' people') +
                ', ' +
                total() +
                '%'
              : 'Assign'
          }}
        </button>
        <fs-popover #popover title="Who does it" align="end">
          <div fsStack [gap]="3" style="inline-size: min(340px, 78vw)">
            <fs-combobox
              aria-label="Add a person"
              placeholder="Add a person"
              [items]="free()"
              [value]="null"
              (valueChange)="addAPerson($event)"
            />
            @if (given().length) {
              <ul fsItemList divided>
                @for (row of given(); track row.who) {
                  @let over = row.share + BUSY[row.who]! > 100;
                  <li>
                    <div fsItem size="xs">
                      <div fsItemMedia>
                        <fs-avatar [name]="nameOf(row.who)" size="sm" decorative />
                      </div>
                      <div fsItemContent>
                        <div fsItemTitle>{{ nameOf(row.who) }}</div>
                        @if (over) {
                          <span fsBadge size="sm" tone="warning">
                            {{ row.share + BUSY[row.who]! - 100 }}% too much
                          </span>
                        } @else {
                          <p fsItemDescription>
                            {{ 100 - BUSY[row.who]! - row.share }}% left
                          </p>
                        }
                      </div>
                      <div fsItemActions>
                        <div style="inline-size: 92px">
                          <fs-number-input
                            size="sm"
                            [min]="10"
                            [max]="100"
                            [step]="10"
                            suffix="%"
                            [value]="row.share"
                            (valueChange)="shareOf(row.who, $event)"
                            [aria]="{ 'aria-label': 'Share of ' + nameOf(row.who) }"
                          />
                        </div>
                        <button
                          fsButton
                          size="sm"
                          variant="ghost"
                          label="Take {{ nameOf(row.who) }} off"
                          (press)="
                            given.set(given().filter((one) => one.who !== row.who))
                          "
                        >
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                          >
                            <path d="M6 6l12 12M18 6L6 18" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </li>
                }
              </ul>
            } @else {
              <p fsText tone="muted" size="sm">Nobody has this task yet.</p>
            }
            <button
              fsButton
              variant="primary"
              (press)="popover.close(); toast.success('Install the glass is assigned')"
            >
              Done
            </button>
          </div>
        </fs-popover>
      </div>
    </div>
  `,
})
export class AssignmentPicker {
  protected readonly nameOf = nameOf;
  protected readonly BUSY = BUSY;
  protected readonly toast = toast;
  protected readonly given = signal([{ who: 'kenji', share: 50 }]);
  protected readonly free = computed(() =>
    PEOPLE.filter((one) => !this.given().some(({ who }) => who === one.id)).map(
      (one) => ({
        value: one.id,
        label: one.name,
        description: `${one.role}, ${100 - BUSY[one.id]!}% free`,
      })
    )
  );
  protected readonly total = computed(() =>
    this.given().reduce((sum, one) => sum + one.share, 0)
  );
  protected readonly addAPerson = (who: string | null) => {
    if (who)
      this.given.set([...this.given(), { who, share: Math.min(50, 100 - BUSY[who]!) }]);
  };
  protected readonly shareOf = (who: string, next: number | null) => {
    this.given.set(
      this.given().map((one) => (one.who === who ? { who, share: next ?? 10 } : one))
    );
  };
}
