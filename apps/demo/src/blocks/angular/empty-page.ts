import { Component, signal } from '@angular/core';
import {
  Button,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyIcon,
  EmptyTitle,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  toast,
} from '@flowact/ui-angular';
import { line } from '@flowact/theme/icons/line';

const SAMPLE = [
  ['Site survey', 'January 11 to 13'],
  ['Order the glass', 'January 14 to 15'],
  ['Install the glass', 'January 21 to 28'],
];

/** A page before its first record: what will be here, and two ways to start. */
@Component({
  selector: 'app-empty-page',
  imports: [
    Button,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyIcon,
    EmptyTitle,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
  ],
  template: `
    @if (tasks().length) {
      <div fsStack [gap]="3">
        <ul fsItemList divided>
          @for (row of tasks(); track row[0]) {
            <li>
              <div fsItem size="sm">
                <div fsItemContent>
                  <div fsItemTitle>{{ row[0] }}</div>
                  <p fsItemDescription>{{ row[1] }}</p>
                </div>
                <div fsItemActions>
                  <button
                    fsButton
                    size="sm"
                    variant="ghost"
                    (press)="tasks.set(tasks().filter((one) => one[0] !== row[0]))"
                    [attr.aria-label]="'Delete ' + row[0]"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </li>
          }
        </ul>
      </div>
    } @else {
      <div fsEmpty style="margin-inline: auto">
        <div fsEmptyIcon>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path [attr.d]="line.icons.calendar!" />
          </svg>
        </div>
        <div fsEmptyTitle>No tasks yet</div>
        <div fsEmptyDescription>
          Add the first one, or look around in a plan we made up.
        </div>
        <div fsEmptyActions>
          <button
            fsButton
            variant="primary"
            (press)="
              tasks.set([['New task', 'No date yet']]); toast.success('New task added')
            "
          >
            Add a task
          </button>
          <button fsButton (press)="tasks.set(SAMPLE)">Use the example</button>
        </div>
      </div>
    }
  `,
})
export class EmptyPage {
  protected readonly line = line;
  protected readonly toast = toast;
  protected readonly SAMPLE = SAMPLE;
  protected readonly tasks = signal<readonly string[][]>([]);
}
