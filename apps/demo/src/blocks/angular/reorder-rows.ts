import { Component, signal } from '@angular/core';
import {
  Button,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemMedia,
  ItemTitle,
  Stack,
  Text,
} from '@flowact/ui-angular';

const FIRST = [
  'Order the glass',
  'Remove old frames',
  'Install the glass',
  'Connect the heating',
  'Hang the lights',
];

/** Rows in an order people choose, with a grip to drag and buttons for the keyboard. */
@Component({
  selector: 'app-reorder-rows',
  imports: [
    Button,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemMedia,
    ItemTitle,
    Stack,
    Text,
  ],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 560px; margin-inline: auto">
      <ul fsItemList divided>
        @for (name of rows(); track name; let i = $index) {
          <li
            draggable
            (dragstart)="
              $event.dataTransfer!.setData('text/plain', name);
              $event.dataTransfer!.effectAllowed = 'move';
              held.set(name)
            "
            (dragend)="held.set(undefined)"
            (dragover)="held() && $event.preventDefault()"
            (dragenter)="held() && held()! !== name && move(held()!, i)"
            (drop)="$event.preventDefault()"
            style="cursor: grab"
            [style.opacity]="held() === name ? 0.45 : 1"
          >
            <div fsItem size="sm">
              <div fsItemMedia>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <circle cx="8" cy="5" r="2" />
                  <circle cx="16" cy="5" r="2" />
                  <circle cx="8" cy="12" r="2" />
                  <circle cx="16" cy="12" r="2" />
                  <circle cx="8" cy="19" r="2" />
                  <circle cx="16" cy="19" r="2" />
                </svg>
              </div>
              <div fsItemContent>
                <div fsItemTitle>{{ i + 1 }}. {{ name }}</div>
              </div>
              <div fsItemActions>
                <button
                  fsButton
                  size="sm"
                  variant="ghost"
                  [disabled]="!i"
                  [attr.aria-label]="'Up: ' + name"
                  (press)="move(name, i - 1)"
                >
                  Up
                </button>
                <button
                  fsButton
                  size="sm"
                  variant="ghost"
                  [disabled]="i === rows().length - 1"
                  [attr.aria-label]="'Down: ' + name"
                  (press)="move(name, i + 1)"
                >
                  Down
                </button>
              </div>
            </div>
          </li>
        }
      </ul>
      <div fsStack direction="row" [gap]="3" align="center" justify="between">
        <p fsText role="status" size="sm" tone="muted">
          {{ said() || 'Drag a row, or use its buttons' }}
        </p>
        <button
          fsButton
          size="sm"
          variant="ghost"
          [disabled]="rows() === FIRST"
          (press)="rows.set(FIRST); said.set('As before')"
        >
          As before
        </button>
      </div>
    </div>
  `,
})
export class ReorderRows {
  protected readonly FIRST = FIRST;
  protected readonly rows = signal(FIRST);
  protected readonly held = signal<string | undefined>(undefined);
  protected readonly said = signal('');
  protected readonly move = (name: string, to: number) => {
    const next = this.rows().filter((one) => one !== name);
    next.splice(to, 0, name);
    this.rows.set(next);
    this.said.set(`${name} is number ${to + 1}`);
  };
}
