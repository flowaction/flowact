import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  SearchInput,
  Stack,
  Switch,
  ToggleGroup,
} from '@flowact/ui-angular';
import { Kanban, KanbanCard } from '@flowact/angular';
import type { RecordField, Scalar } from '@flowact/data';
import { at, dayText, isTask, makePlan, nameOf, PEOPLE, type Task } from './plan.ts';

const TODAY = at(1, 19, 8);
const whoOf = (task: Task) => String(task.who?.[0]?.resource ?? '');
const late = (task: Task) =>
  (task.end ?? 0) < TODAY + 3 * 1440 && (task.progress ?? 0) < 1;
const stateOf = (task: Task) =>
  (task.progress ?? 0) >= 1 ? 'done' : (task.progress ?? 0) > 0 ? 'now' : 'next';
const BY: Readonly<
  Record<
    string,
    { field: RecordField<Task, Scalar>; columns: { id: string; label: string }[] }
  >
> = {
  state: {
    field: {
      read: stateOf,
      write: (task, to) => ({
        ...task,
        progress: to === 'done' ? 1 : to === 'now' ? 0.5 : 0,
      }),
    },
    columns: [
      { id: 'next', label: 'Next' },
      { id: 'now', label: 'Now' },
      { id: 'done', label: 'Done' },
    ],
  },
  who: {
    field: {
      read: whoOf,
      write: (task, who) => ({ ...task, who: who ? [{ resource: String(who) }] : [] }),
    },
    columns: PEOPLE.map(({ id, name }) => ({ id, label: name })),
  },
};
const GROUPS = [
  { value: 'state', label: 'By state' },
  { value: 'who', label: 'By person' },
];

/** A board you can group by person or by how far the work is, and narrow to what is late. */
@Component({
  selector: 'app-board-toolbar',
  imports: [Avatar, Badge, Kanban, KanbanCard, SearchInput, Stack, Switch, ToggleGroup],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="3" align="center" wrap>
        <div style="inline-size: 220px">
          <fs-search-input
            placeholder="Search tasks"
            [(value)]="word"
            [aria]="{ 'aria-label': 'Search tasks' }"
          />
        </div>
        <fs-toggle-group
          label="Columns"
          [items]="GROUPS"
          [value]="[by()]"
          (valueChange)="onChange($event)"
          variant="segmented"
          [emptiable]="false"
        />
        <fs-switch label="Ends this week" [(checked)]="only" />
      </div>
      <div style="height: 340px">
        @for (key of [by()]; track key) {
          <fs-kanban
            [store]="store"
            [column]="field()"
            [columns]="columns()"
            rank="rank"
            [filter]="shown()"
            [cardHeight]="76"
            [columnWidth]="by() === 'who' ? 200 : 260"
            label="Tasks"
          >
            <ng-template fsKanbanCard let-task>
              <div
                fsStack
                direction="row"
                [gap]="2"
                justify="between"
                align="center"
                style="padding: 10px; inline-size: 100%; box-sizing: border-box"
              >
                <div fsStack [gap]="1" style="min-inline-size: 0">
                  <strong>{{ task.name }}</strong>
                  <span>To {{ dayText(task.end) }}</span>
                </div>
                <div fsStack [gap]="1" align="end">
                  @if (whoOf(task)) {
                    <fs-avatar [name]="nameOf(whoOf(task))" size="xs" />
                  }
                  @if (late(task)) {
                    <span fsBadge size="sm" tone="warning">Soon</span>
                  }
                </div>
              </div>
            </ng-template>
          </fs-kanban>
        }
      </div>
    </div>
  `,
})
export class BoardToolbar {
  protected readonly GROUPS = GROUPS;
  protected readonly dayText = dayText;
  protected readonly whoOf = whoOf;
  protected readonly nameOf = nameOf;
  protected readonly late = late;
  private readonly made = makePlan();
  protected readonly store = this.made.store;
  protected readonly by = signal('state');
  protected readonly word = signal('');
  protected readonly only = signal(false);
  protected readonly shown = computed(() => {
    const look = this.word().trim().toLowerCase();
    const wanted = this.only() ? late : isTask;
    return (task: Task) =>
      isTask(task) && wanted(task) && task.name.toLowerCase().includes(look);
  });
  protected readonly field = computed(() => BY[this.by()]!.field);
  protected readonly columns = computed(() => BY[this.by()]!.columns);
  protected readonly onChange = ([next]: string[]) => {
    if (next) this.by.set(next);
  };
}
