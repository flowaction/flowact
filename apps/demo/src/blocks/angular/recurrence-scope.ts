import { Component, signal } from '@angular/core';
import {
  Badge,
  Button,
  Dialog,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  RadioGroup,
  Stack,
} from '@flowact/ui-angular';

const DATES = ['January 6', 'January 13', 'January 20', 'January 27', 'February 3'];
const HERE = 2;
const SCOPES = [
  { value: 'one', label: 'Only January 20' },
  { value: 'next', label: 'January 20 and the ones after it' },
  { value: 'all', label: 'All five' },
];
const moved = (scope: string | undefined, i: number) =>
  scope === 'all' || (scope === 'one' && i === HERE) || (scope === 'next' && i >= HERE);

/** Changing one of many: this one, this and the next ones, or all. The list shows what each choice does. */
@Component({
  selector: 'app-recurrence-scope',
  imports: [
    Badge,
    Button,
    Dialog,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    RadioGroup,
    Stack,
  ],
  template: `
    <div fsStack [gap]="3">
      <ul fsItemList divided>
        @for (day of DATES; track day; let i = $index) {
          <li>
            <div fsItem size="sm">
              <div fsItemContent>
                <div fsItemTitle>
                  Site meeting, {{ day }}, {{ moved(done(), i) ? '14:00' : '09:00' }}
                </div>
              </div>
              <div fsItemActions>
                @if (moved(done(), i)) {
                  <span fsBadge size="sm">Moved</span>
                }
                @if (i === HERE && !done()) {
                  <button fsButton size="sm" (press)="open.set(true)">
                    Move to 14:00
                  </button>
                }
              </div>
            </div>
          </li>
        }
      </ul>
      @if (done()) {
        <div fsStack direction="row">
          <button fsButton size="sm" (press)="done.set(undefined)">Undo</button>
        </div>
      }
      <fs-dialog title="Which meetings move?" size="sm" [(open)]="open">
        @if (open()) {
          <div fsStack [gap]="4">
            <fs-radio-group label="Meetings" [items]="SCOPES" [(value)]="scope" />
            <div fsStack direction="row" [gap]="2" justify="end">
              <button fsButton variant="ghost" (press)="open.set(false)">Cancel</button>
              <button
                fsButton
                variant="primary"
                (press)="done.set(scope()); open.set(false)"
              >
                Move {{ DATES.filter((_, i) => moved(scope(), i)).length }}
              </button>
            </div>
          </div>
        }
      </fs-dialog>
    </div>
  `,
})
export class RecurrenceScope {
  protected readonly DATES = DATES;
  protected readonly moved = moved;
  protected readonly HERE = HERE;
  protected readonly SCOPES = SCOPES;
  protected readonly scope = signal('one');
  protected readonly done = signal<string | undefined>(undefined);
  protected readonly open = signal(false);
}
