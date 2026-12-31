import { Component } from '@angular/core';
import { Resizable, ResizableHandle, ResizablePanel } from '@flowact/ui-angular';
import { Gantt, TimelineView } from '@flowact/angular';
import {
  assigned,
  calendar,
  columns,
  fields,
  isTask,
  lanes,
  makePlan,
  type Person,
  START,
  times,
  titleOf,
  wall,
} from './plan.ts';

const LOAD = { assignments: assigned };
const TEXT = { lane: 'Person', none: 'Nobody yet' };

/** The plan above and the load of each person below, over one store. Move a task and the load follows. */
@Component({
  selector: 'app-plan-load',
  imports: [Gantt, Resizable, ResizableHandle, ResizablePanel, TimelineView],
  template: `
    <div style="height: 620px">
      <div fsResizable orientation="vertical" [defaultSizes]="[52, 48]">
        <div fsResizablePanel [minSize]="25">
          <fs-gantt
            [store]="store"
            [fields]="fields"
            [scheduler]="scheduler"
            [calendar]="calendar"
            [columns]="columns"
            treeColumn="name"
            [gridWidth]="180"
            [hideNonWorking]="true"
            zone="UTC"
            locale="en-US"
            label="Greenhouse retrofit"
          />
        </div>
        <div fsResizableHandle label="Height of the load" grip></div>
        <div fsResizablePanel [minSize]="25">
          <fs-timeline-view
            [store]="store"
            [fields]="times"
            [title]="titleOf"
            [filter]="isTask"
            [lanes]="lanes"
            [load]="LOAD"
            [calendar]="calendar"
            [hideNonWorking]="true"
            [undated]="false"
            [toolbar]="false"
            preset="month"
            [date]="dateOf"
            zone="UTC"
            locale="en-US"
            [messages]="TEXT"
            label="Load of each person"
          />
        </div>
      </div>
    </div>
  `,
})
export class PlanLoad {
  protected readonly fields = fields;
  protected readonly calendar = calendar;
  protected readonly columns = columns;
  protected readonly times = times;
  protected readonly titleOf = titleOf;
  protected readonly isTask = isTask;
  protected readonly lanes = lanes;
  protected readonly LOAD = LOAD;
  protected readonly TEXT = TEXT;
  private readonly made = makePlan();
  protected readonly store = this.made.store;
  protected readonly scheduler = this.made.scheduler;
  protected readonly dateOf = wall(START);
}
