import { Component, signal } from '@angular/core';
import {
  AlertDialog,
  Badge,
  Button,
  Dialog,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  Text,
  Trigger,
} from '@flowact/ui-angular';

interface App {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  readonly may: readonly string[];
  readonly on: boolean;
  readonly broken?: boolean;
}
const FIRST: readonly App[] = [
  {
    id: 'mail',
    name: 'Mail',
    text: 'Letters become tasks',
    may: ['Read letters you mark', 'Write drafts'],
    on: true,
  },
  {
    id: 'books',
    name: 'Bookkeeping',
    text: 'Invoices go over by themselves',
    may: ['Read invoices'],
    on: true,
    broken: true,
  },
  {
    id: 'calendar',
    name: 'Calendar',
    text: 'Meetings on both sides',
    may: ['Read your calendar', 'Add meetings'],
    on: false,
  },
];

/** Other apps that work with this one: what each may do, and how to cut it off. */
@Component({
  selector: 'app-connected-apps',
  imports: [
    AlertDialog,
    Badge,
    Button,
    Dialog,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 640px; margin-inline: auto">
      <ul fsItemList divided>
        @for (app of apps(); track app.id) {
          <li>
            <div fsItem style="flex-wrap: wrap">
              <div fsItemContent style="flex: 1 1 200px">
                <div fsItemTitle>
                  {{ app.name }}
                  @if (app.on) {
                    <span fsBadge size="sm" [tone]="app.broken ? 'danger' : 'success'">
                      {{ app.broken ? 'Has to sign in again' : 'Connected' }}
                    </span>
                  }
                </div>
                <p fsItemDescription>{{ app.text }}</p>
              </div>
              <div fsItemActions>
                @if (app.on) {
                  @if (app.broken) {
                    <button
                      fsButton
                      size="sm"
                      variant="primary"
                      [attr.aria-label]="'Sign in again: ' + app.name"
                      (press)="put(app.id, { broken: false })"
                    >
                      Sign in again
                    </button>
                  }
                  <button
                    fsButton
                    size="sm"
                    [attr.aria-label]="'Cut off ' + app.name"
                    [fsTrigger]="dialog"
                  >
                    Cut off
                  </button>
                  <fs-alert-dialog
                    #dialog
                    title="Cut off {{ app.name }}?"
                    description="What it brought so far stays."
                    tone="danger"
                    [messages]="{ confirm: 'Cut it off' }"
                    [onConfirm]="confirm(app)"
                  />
                } @else {
                  <button
                    fsButton
                    size="sm"
                    [attr.aria-label]="'Connect ' + app.name"
                    (press)="asking.set(app)"
                  >
                    Connect
                  </button>
                }
              </div>
            </div>
          </li>
        }
      </ul>
      <fs-dialog
        title="Connect {{ asking()?.name ?? '' }}"
        size="sm"
        [open]="!!asking()"
        (openChange)="connect($event)"
      >
        <div fsStack [gap]="4">
          <p fsText>It will be able to:</p>
          <ul style="margin: 0; padding-inline-start: 20px">
            @for (one of asking()?.may; track one) {
              <li>{{ one }}</li>
            }
          </ul>
          <div fsStack direction="row" [gap]="2" justify="end">
            <button fsButton variant="ghost" (press)="asking.set(undefined)">
              Not now
            </button>
            <button
              fsButton
              variant="primary"
              (press)="put(asking()!.id, { on: true }); asking.set(undefined)"
            >
              Allow it
            </button>
          </div>
        </div>
      </fs-dialog>
    </div>
  `,
})
export class ConnectedApps {
  protected readonly apps = signal(FIRST);
  protected readonly asking = signal<App | undefined>(undefined);
  protected readonly put = (id: string, next: Partial<App>) => {
    this.apps.set(
      this.apps().map((one) => (one.id === id ? { ...one, ...next } : one))
    );
  };
  protected readonly confirm = (app: App) => () =>
    this.put(app.id, { on: false, broken: false });
  protected readonly connect = (open: boolean) => {
    if (!open) this.asking.set(undefined);
  };
}
