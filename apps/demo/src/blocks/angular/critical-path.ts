import { afterRenderEffect, Component, signal, viewChild } from '@angular/core';
import {
  Badge,
  Column,
  Columns,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  Stack,
  Switch,
} from '@flowact/ui-angular';
import { Gantt } from '@flowact/angular';
import { at, calendar, columns, DAY, fields, isTask, makePlan } from './plan.ts';

const TODAY = at(1, 19, 8);

/** The tasks that decide the end of the plan, and how long the others can wait. Move a bar and the list follows. */
@Component({
  selector: 'app-critical-path',
  imports: [
    Badge,
    Column,
    Columns,
    Gantt,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    Stack,
    Switch,
  ],
  template: `
    <div fsStack [gap]="4">
      <fs-switch label="Show the critical path" [(checked)]="on" />
      <div fsColumns [columns]="{ base: 1, md: 3 }" [gap]="4">
        <div fsColumn [span]="{ base: 1, md: 2 }">
          <div style="height: 340px">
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
              [critical]="on()"
              zone="UTC"
              locale="en-US"
              label="Greenhouse retrofit"
            />
          </div>
        </div>
        <div fsColumn>
          <ul fsItemList divided>
            @for (row of spare(); track row.name) {
              <li>
                <div fsItem size="sm">
                  <div fsItemContent>
                    <div fsItemTitle>{{ row.name }}</div>
                  </div>
                  <div fsItemActions>
                    @if (row.days > 0) {
                      <span fsBadge size="sm" tone="success">
                        Can wait {{ row.days }} {{ row.days === 1 ? 'day' : 'days' }}
                      </span>
                    } @else {
                      <span fsBadge size="sm" tone="danger">Cannot wait</span>
                    }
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
export class CriticalPath {
  protected readonly fields = fields;
  protected readonly calendar = calendar;
  protected readonly columns = columns;
  protected readonly TODAY = TODAY;
  private readonly made = makePlan();
  protected readonly store = this.made.store;
  protected readonly scheduler = this.made.scheduler;
  protected readonly on = signal(true);
  protected readonly gantt = viewChild(Gantt);
  protected readonly spare = signal<readonly { name: string; days: number }[]>([]);

  constructor() {
    afterRenderEffect((onCleanup) => {
      const read = () => {
        const plan = this.gantt()?.engine?.getSchedule();
        const tasks = plan?.ok ? plan.tasks : undefined;
        this.spare.set(
          this.store
            .ids()
            .map((id) => this.store.get(id)!)
            .filter((one) => isTask(one) && (one.progress ?? 0) < 1)
            .map(({ id, name }) => ({
              name,
              days: Math.round((tasks?.get(id)?.totalSlack ?? 0) / DAY),
            }))
            .sort((a, b) => a.days - b.days)
        );
      };
      read();
      onCleanup(this.store.subscribe(read));
    });
  }
}
