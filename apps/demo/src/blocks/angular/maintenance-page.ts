import { Component, effect, signal } from '@angular/core';
import {
  Badge,
  Button,
  Field,
  Form,
  Heading,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  Progress,
  Stack,
  Text,
  type FormValues,
} from '@flowact/ui-angular';

const PARTS = [
  { name: 'Plans', state: 'Read only' },
  { name: 'Orders', state: 'Closed' },
  { name: 'Files', state: 'Works' },
];
const TONE = { Works: 'success', 'Read only': 'warning', Closed: 'danger' } as Readonly<
  Record<string, 'success' | 'warning' | 'danger'>
>;

/** The app is closed for a while: until when, what still works, and word when it is over. */
@Component({
  selector: 'app-maintenance-page',
  imports: [
    Badge,
    Button,
    Field,
    Form,
    Heading,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    Progress,
    Stack,
    Text,
  ],
  template: `
    <div
      fsStack
      [gap]="5"
      style="max-inline-size: 520px; margin-inline: auto; padding-block: 16px"
    >
      <div fsStack [gap]="2" align="center">
        <h3 fsHeading [size]="2" style="text-align: center">
          {{ left() ? 'Back in ' + left() + ' minutes' : 'We are back' }}
        </h3>
        <p fsText tone="muted" style="text-align: center">
          We move to a faster server. Nothing of yours is lost.
        </p>
      </div>
      <fs-progress label="How far the move is" [value]="60 - left()" [max]="60" />
      <ul fsItemList divided aria-label="What works">
        @for (row of PARTS; track row.name) {
          <li>
            <div fsItem size="sm">
              <div fsItemContent>
                <div fsItemTitle>{{ row.name }}</div>
              </div>
              <div fsItemActions>
                <span fsBadge size="sm" [tone]="left() ? TONE[row.state]! : 'success'">
                  {{ left() ? row.state : 'Works' }}
                </span>
              </div>
            </div>
          </li>
        }
      </ul>
      @if (told()) {
        <p fsText role="status">We write to {{ told()! }} when it is over.</p>
      } @else {
        <form fsForm [onSubmit]="submit">
          <div fsStack direction="row" [gap]="2" align="end">
            <div style="flex: 1">
              <fs-field label="Tell me when it is over" name="email" required>
                <input fsInput type="email" autocomplete="email" />
              </fs-field>
            </div>
            <button fsButton type="submit">Tell me</button>
          </div>
        </form>
      }
      <div fsStack direction="row" justify="center">
        <button fsButton variant="ghost" (press)="left.set(left() ? 0 : 42)">
          {{ left() ? 'Skip the wait' : 'Start again' }}
        </button>
      </div>
    </div>
  `,
})
export class MaintenancePage {
  protected readonly PARTS = PARTS;
  protected readonly TONE = TONE;
  protected readonly left = signal(42);
  protected readonly told = signal<string | undefined>(undefined);
  protected readonly submit = ({ email }: FormValues) => {
    this.told.set(String(email));
  };

  constructor() {
    effect((onCleanup) => {
      if (!this.left()) return;
      const timer = setTimeout(() => {
        this.left.set(this.left() - 1);
      }, 60_000);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
