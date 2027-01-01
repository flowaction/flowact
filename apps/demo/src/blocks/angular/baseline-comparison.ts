import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Column,
  Columns,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  Switch,
} from '@flowact/ui-angular';
import { Gantt } from '@flowact/angular';
import { createStore } from '@flowact/data';
import type { GanttFields } from '@flowact/gantt';
import {
  at,
  calendar,
  columns,
  dayText,
  fields,
  isTask,
  makePlan,
  type Task,
} from './plan.ts';

interface Row extends Task {
  readonly wasStart?: number;
  readonly wasEnd?: number;
}
const DAY = 1440;
const TODAY = at(1, 19, 8);
/** How many days later each task is than the plan everyone agreed to. */
const LATE: Readonly<Record<string, number>> = {
  glass: 2,
  heating: 1,
  lights: 4,
  check: 5,
};
const rows = () => {
  const { store } = makePlan();
  return createStore<Row>({
    getId: (one) => one.id,
    records: store.ids().map((id): Row => {
      const task = store.get(id)!,
        days = (LATE[task.id] ?? 0) * DAY;
      return isTask(task)
        ? { ...task, wasStart: task.start! - days, wasEnd: task.end! - days }
        : task;
    }),
  });
};
const plain: GanttFields<Row> = fields;
const both: GanttFields<Row> = {
  ...fields,
  baselineStart: 'wasStart',
  baselineEnd: 'wasEnd',
};

/** The plan as it was agreed under the plan as it is now, and how many days each task has moved. */
@Component({
  selector: 'app-baseline-comparison',
  imports: [
    Badge,
    Column,
    Columns,
    Gantt,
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
    <div fsStack [gap]="4">
      <fs-switch label="Show the agreed plan" [(checked)]="on" />
      <div fsColumns [columns]="{ base: 1, md: 3 }" [gap]="4">
        <div fsColumn [span]="{ base: 1, md: 2 }">
          <div style="height: 340px">
            @for (key of [key()]; track key) {
              <fs-gantt
                [store]="store"
                [fields]="on() ? both : plain"
                [calendar]="calendar"
                [columns]="columns"
                treeColumn="name"
                [gridWidth]="180"
                zoom="week"
                [now]="() => TODAY"
                [readOnly]="true"
                zone="UTC"
                locale="en-US"
                label="Plan and agreed plan"
              />
            }
          </div>
        </div>
        <div fsColumn>
          <ul fsItemList divided>
            @for (task of late; track task.id) {
              <li>
                <div fsItem size="sm">
                  <div fsItemContent>
                    <div fsItemTitle>{{ task.name }}</div>
                    <p fsItemDescription>
                      {{ dayText(task.wasEnd) }}, now {{ dayText(task.end) }}
                    </p>
                  </div>
                  <div fsItemActions>
                    <span
                      fsBadge
                      size="sm"
                      [tone]="LATE[task.id]! > 3 ? 'danger' : 'warning'"
                    >
                      {{ LATE[task.id] }}
                      {{ LATE[task.id] === 1 ? 'day' : 'days' }} late
                    </span>
                  </div>
                </div>
              </li>
            }
          </ul>
        </div>
      </div>
    </div>
  `,
})
export class BaselineComparison {
  protected readonly both = both;
  protected readonly plain = plain;
  protected readonly calendar = calendar;
  protected readonly columns = columns;
  protected readonly TODAY = TODAY;
  protected readonly dayText = dayText;
  protected readonly LATE = LATE;
  protected readonly store = rows();
  protected readonly on = signal(true);
  protected readonly late = this.store
    .ids()
    .map((id) => this.store.get(id)!)
    .filter((task) => LATE[task.id])
    .sort((a, b) => LATE[b.id]! - LATE[a.id]!);
  protected readonly key = computed(() => String(this.on()));
}
