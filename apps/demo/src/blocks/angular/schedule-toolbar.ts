import { Component, DestroyRef, inject, signal, viewChild } from '@angular/core';
import {
  Stack,
  toast,
  ToggleGroup,
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarSeparator,
} from '@flowact/ui-angular';
import { Gantt } from '@flowact/angular';
import type { Minute } from '@flowact/scheduling';
import { at, calendar, columns, DAY, fields, makePlan, START } from './plan.ts';

const ZOOMS = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];
const TODAY = at(1, 19, 8) as Minute;

/** What people do to a plan most, in one row over it. */
@Component({
  selector: 'app-schedule-toolbar',
  imports: [
    Gantt,
    Stack,
    ToggleGroup,
    Toolbar,
    ToolbarButton,
    ToolbarGroup,
    ToolbarSeparator,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="3" justify="between" align="center" wrap>
        <div fsToolbar label="Plan" style="inline-size: fit-content">
          <div fsToolbarGroup label="Change">
            <button fsToolbarButton variant="primary" (press)="add()">Add task</button>
            <button fsToolbarButton [disabled]="!live().canUndo" (press)="store.undo()">
              Undo
            </button>
            <button fsToolbarButton [disabled]="!live().canRedo" (press)="store.redo()">
              Redo
            </button>
          </div>
          <div fsToolbarSeparator></div>
          <button fsToolbarButton (press)="gantt()?.engine?.scrollToTime(TODAY)">
            Today
          </button>
        </div>
        <fs-toggle-group
          label="Zoom"
          [items]="ZOOMS"
          [value]="[zoom()]"
          (valueChange)="onChange($event)"
          variant="segmented"
          [emptiable]="false"
        />
      </div>
      <div style="height: 340px">
        <fs-gantt
          [store]="store"
          [fields]="fields"
          [scheduler]="scheduler"
          [calendar]="calendar"
          [columns]="columns"
          treeColumn="name"
          [gridWidth]="180"
          [zoom]="zoom()"
          [now]="() => TODAY"
          zone="UTC"
          locale="en-US"
          label="Greenhouse retrofit"
        />
      </div>
    </div>
  `,
})
export class ScheduleToolbar {
  protected readonly TODAY = TODAY;
  protected readonly ZOOMS = ZOOMS;
  protected readonly fields = fields;
  protected readonly calendar = calendar;
  protected readonly columns = columns;
  private readonly made = makePlan();
  protected readonly store = this.made.store;
  protected readonly scheduler = this.made.scheduler;
  protected readonly zoom = signal('day');
  protected readonly gantt = viewChild(Gantt);
  private readonly version = signal(0);
  protected readonly add = () => {
    this.store.transact((draft) =>
      draft.add({
        id: crypto.randomUUID(),
        name: 'New task',
        kind: 'task',
        parent: 'build',
        start: START,
        end: START,
        duration: 2 * DAY,
        preds: [{ source: 'frames' }],
      })
    );
    toast.success('New task added under Build');
  };
  protected readonly onChange = ([next]: string[]) => {
    if (next) this.zoom.set(next);
  };
  // The store as it is now: what reads it here is drawn again when it changes.
  protected readonly live = () => (this.version(), this.store);

  constructor() {
    inject(DestroyRef).onDestroy(
      this.store.subscribe(() => this.version.update((now) => now + 1))
    );
  }
}
