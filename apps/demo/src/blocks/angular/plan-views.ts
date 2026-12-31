import { Component, DestroyRef, inject, signal } from '@angular/core';
import { Button, Stack, Tabs } from '@flowact/ui-angular';
import { Gantt, Grid, Kanban, KanbanCard } from '@flowact/angular';
import type { ColumnDef } from '@flowact/grid';
import type { RecordField, Scalar } from '@flowact/data';
import {
  calendar,
  columns,
  DAY,
  dayText,
  fields,
  isTask,
  makePlan,
  nameOf,
  PEOPLE,
  type Task,
} from './plan.ts';

const VIEWS = [
  { value: 'plan', label: 'Plan' },
  { value: 'table', label: 'Table' },
  { value: 'board', label: 'Board' },
];
const whoOf = (task: Task) => String(task.who?.[0]?.resource ?? '');
const WHO: RecordField<Task, Scalar> = {
  read: whoOf,
  write: (task, who) => ({ ...task, who: who ? [{ resource: String(who) }] : [] }),
};
const BOARD = [
  { id: '', label: 'Nobody yet' },
  ...PEOPLE.map((one) => ({ id: one.id, label: one.name })),
];
const TABLE: ColumnDef<Task>[] = [
  {
    id: 'name',
    header: 'Task',
    width: 240,
    value: (task) => task.name,
    set: (task, name) => ({ ...task, name: String(name) }),
  },
  { id: 'who', header: 'Who', width: 160, value: (task) => nameOf(whoOf(task)) },
  {
    id: 'start',
    header: 'Start',
    width: 100,
    value: (task) => task.start ?? null,
    format: (start) => dayText(Number(start)),
  },
  {
    id: 'days',
    header: 'Days',
    width: 80,
    align: 'end',
    value: (task) => (task.duration ?? 0) / DAY,
  },
  {
    id: 'done',
    header: 'Done',
    width: 80,
    align: 'end',
    value: (task) => Math.round((task.progress ?? 0) * 100),
    format: (done) => `${done}%`,
  },
];
const QUERY = { filter: isTask };

/** One set of tasks as a plan, a table, and a board. A change in one is there in the others. */
@Component({
  selector: 'app-plan-views',
  imports: [Button, Gantt, Grid, Kanban, KanbanCard, Stack, Tabs],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" justify="between" align="center" [gap]="3" wrap>
        <fs-tabs label="View" [items]="VIEWS" [(value)]="view" />
        <button fsButton [disabled]="!live().canUndo" (press)="store.undo()">
          Undo
        </button>
      </div>
      <div style="height: 380px">
        @if (view() === 'plan') {
          <fs-gantt
            [store]="store"
            [fields]="fields"
            [scheduler]="scheduler"
            [calendar]="calendar"
            [columns]="columns"
            treeColumn="name"
            [gridWidth]="180"
            zone="UTC"
            locale="en-US"
            label="Plan"
          />
        }
        @if (view() === 'table') {
          <fs-grid
            [source]="store"
            [columns]="TABLE"
            [query]="QUERY"
            [rowHeight]="38"
            locale="en-US"
            label="Tasks"
          />
        }
        @if (view() === 'board') {
          <fs-kanban
            [store]="store"
            [column]="WHO"
            [columns]="BOARD"
            rank="rank"
            [filter]="isTask"
            [cardHeight]="64"
            [columnWidth]="190"
            label="Tasks by person"
          >
            <ng-template fsKanbanCard let-task>
              <div fsStack [gap]="1" style="padding: 10px">
                <strong>{{ task.name }}</strong>
                <span>{{ dayText(task.start) }} to {{ dayText(task.end) }}</span>
              </div>
            </ng-template>
          </fs-kanban>
        }
      </div>
    </div>
  `,
})
export class PlanViews {
  protected readonly VIEWS = VIEWS;
  protected readonly fields = fields;
  protected readonly calendar = calendar;
  protected readonly columns = columns;
  protected readonly TABLE = TABLE;
  protected readonly QUERY = QUERY;
  protected readonly WHO = WHO;
  protected readonly BOARD = BOARD;
  protected readonly isTask = isTask;
  protected readonly dayText = dayText;
  private readonly made = makePlan();
  protected readonly store = this.made.store;
  protected readonly scheduler = this.made.scheduler;
  protected readonly view = signal('plan');
  private readonly version = signal(0);
  // The store as it is now: what reads it here is drawn again when it changes.
  protected readonly live = () => (this.version(), this.store);

  constructor() {
    inject(DestroyRef).onDestroy(
      this.store.subscribe(() => this.version.update((now) => now + 1))
    );
  }
}
