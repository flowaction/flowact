import { Component, computed, signal } from '@angular/core';
import {
  Alert,
  AlertActions,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  Switch,
} from '@flowact/ui-angular';

const FREE = { day: 'Thursday, January 21', time: '14:00', hours: 2 };
const WAITING = [
  {
    id: 1,
    who: 'Clara Mendes',
    what: 'Measure the door',
    hours: 1,
    since: 6,
    near: true,
  },
  { id: 2, who: 'Tomas Berg', what: 'Look at a leak', hours: 2, since: 4, near: false },
  {
    id: 3,
    who: 'Sara Costa',
    what: 'New window, first visit',
    hours: 2,
    since: 9,
    near: true,
  },
  {
    id: 4,
    who: 'Oscar Lind',
    what: 'Paint the frames',
    hours: 6,
    since: 12,
    near: true,
  },
];

/** A free place, and the requests that fit it. */
@Component({
  selector: 'app-waiting-list',
  imports: [
    Alert,
    AlertActions,
    AlertDescription,
    AlertTitle,
    Badge,
    Button,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    Switch,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 640px; margin-inline: auto">
      <div fsAlert [tone]="got() ? 'success' : 'info'" live="polite">
        <div fsAlertTitle>{{ FREE.day }}, {{ FREE.time }}</div>
        <div fsAlertDescription>
          {{
            got()
              ? '' + got()!.who + ' has it now, and gets a message.'
              : '' + FREE.hours + ' hours are free, because a visit was called off.'
          }}
        </div>
        @if (got()) {
          <div fsAlertActions>
            <button fsButton size="sm" (press)="given.set(undefined)">Undo</button>
          </div>
        }
      </div>
      <fs-switch label="Also those that need more time" [(checked)]="all" />
      <ul fsItemList divided>
        @for (one of shown(); track one.id) {
          <li>
            <div fsItem size="sm" style="flex-wrap: wrap">
              <div fsItemContent style="flex: 1 1 200px">
                <div fsItemTitle>{{ one.who }}</div>
                <p fsItemDescription>
                  {{ one.what }}, {{ one.hours }}
                  {{ one.hours === 1 ? 'hour' : 'hours' }}, waiting for
                  {{ one.since }} days
                </p>
              </div>
              <div fsItemActions>
                @if (one.near) {
                  <span fsBadge size="sm">Near by</span>
                }
                <button
                  fsButton
                  size="sm"
                  [disabled]="!fits(one) || given() !== undefined"
                  [attr.aria-label]="'Offer it to ' + one.who"
                  (press)="given.set(one.id)"
                >
                  Offer it
                </button>
              </div>
            </div>
          </li>
        }
      </ul>
    </div>
  `,
})
export class WaitingList {
  protected readonly FREE = FREE;
  protected readonly given = signal<number | undefined>(undefined);
  protected readonly all = signal(false);
  protected readonly fits = (one: (typeof WAITING)[number]) => one.hours <= FREE.hours;
  protected readonly shown = computed(() =>
    WAITING.filter((one) => this.all() || this.fits(one)).sort(
      (a, b) =>
        Number(this.fits(b)) - Number(this.fits(a)) ||
        Number(b.near) - Number(a.near) ||
        b.since - a.since
    )
  );
  protected readonly got = computed(() =>
    WAITING.find(({ id }) => id === this.given())
  );
}
