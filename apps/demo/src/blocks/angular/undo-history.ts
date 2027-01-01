import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import {
  Badge,
  Button,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  Popover,
  Stack,
  Text,
  Trigger,
} from '@flowact/ui-angular';
import { Gantt } from '@flowact/angular';
import { calendar, columns, DAY, fields, makePlan, at as minute } from './plan.ts';

const TODAY = minute(1, 19, 8);

/** Everything you changed in this plan, newest first. Go back to any of them. */
@Component({
  selector: 'app-undo-history',
  imports: [
    Badge,
    Button,
    Gantt,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    Popover,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 780px; margin-inline: auto">
      <div fsStack direction="row" [gap]="2" wrap>
        <button fsButton (press)="longer('glass')">Glass, a day longer</button>
        <button fsButton (press)="longer('heating')">Heating, a day longer</button>
        <button fsButton [disabled]="!steps().length" [fsTrigger]="popover">
          History, {{ at() }} of {{ steps().length }}
        </button>
        <fs-popover #popover title="What you changed" align="end">
          <ul
            fsItemList
            divided
            style="inline-size: min(300px, 76vw); max-block-size: 280px; overflow: auto"
          >
            @for (i of rows(); track i) {
              <li>
                <div fsItem size="xs">
                  <div fsItemContent>
                    <div fsItemTitle>{{ steps()[i] }}</div>
                  </div>
                  <div fsItemActions>
                    @if (i + 1 === at()) {
                      <span fsBadge size="sm">Now</span>
                    } @else {
                      <button
                        fsButton
                        size="sm"
                        variant="ghost"
                        (press)="go(i + 1)"
                        [attr.aria-label]="'Go to step ' + (i + 1) + ', ' + steps()[i]"
                      >
                        Go here
                      </button>
                    }
                  </div>
                </div>
              </li>
            }
            <li>
              <div fsItem size="xs">
                <div fsItemContent><div fsItemTitle>As you opened it</div></div>
                <div fsItemActions>
                  @if (at() === 0) {
                    <span fsBadge size="sm">Now</span>
                  } @else {
                    <button fsButton size="sm" variant="ghost" (press)="go(0)">
                      Go here
                    </button>
                  }
                </div>
              </div>
            </li>
          </ul>
        </fs-popover>
      </div>
      <div style="height: 330px">
        <fs-gantt
          [store]="store"
          [fields]="fields"
          [scheduler]="scheduler"
          [calendar]="calendar"
          [columns]="columns"
          treeColumn="name"
          [gridWidth]="180"
          zoom="week"
          [now]="() => TODAY"
          zone="UTC"
          locale="en-US"
          label="Greenhouse retrofit"
        />
      </div>
      <p fsText tone="muted" size="sm">
        Drag a bar, or press a button, then open the history.
      </p>
    </div>
  `,
})
export class UndoHistory {
  protected readonly fields = fields;
  protected readonly calendar = calendar;
  protected readonly columns = columns;
  protected readonly TODAY = TODAY;
  private readonly made = makePlan();
  protected readonly store = this.made.store;
  protected readonly scheduler = this.made.scheduler;
  protected readonly past = signal<{
    readonly steps: readonly string[];
    readonly at: number;
  }>({ steps: [], at: 0 });
  protected readonly steps = computed(() => this.past().steps);
  protected readonly at = computed(() => this.past().at);
  private moving = false;
  protected readonly go = async (to: number) => {
    this.moving = true;
    for (let i = this.at(); i > to; i--) await this.store.undo();
    for (let i = this.at(); i < to; i++) await this.store.redo();
    this.moving = false;
    this.past.set({ steps: this.steps(), at: to });
  };
  protected readonly longer = (id: string) =>
    this.store.transact((draft) =>
      draft.update(id, { duration: this.store.get(id)!.duration! + DAY })
    );
  protected readonly rows = computed(() => [...this.steps().keys()].reverse());

  constructor() {
    // The store tells what changed; the list keeps a name for each step.
    inject(DestroyRef).onDestroy(
      this.store.subscribe((change) => {
        if (this.moving) return;
        const name = change.changes[0]?.after?.name ?? 'The plan';
        this.past.update((now) => ({
          steps: [...now.steps.slice(0, now.at), `${name} changed`],
          at: now.at + 1,
        }));
      })
    );
  }
}
