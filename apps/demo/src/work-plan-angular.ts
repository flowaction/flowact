/** Work plan, Angular: the vanilla page's three options through the Angular wrappers. */
import { Component, ViewChild } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Gantt, Grid, Scheduler } from '@flowact/angular';
import type { WorkRow } from '@flowact/gantt';
import { gantt, hours, team, type Person, type Task } from './work-plan-setup.ts';

performance.mark('fs:render-start');

@Component({
  selector: 'fs-work-plan-demo',
  imports: [Gantt, Grid, Scheduler],
  template: `
    <fs-gantt [store]="g.store" [fields]="g.fields" [calendar]="g.calendar" [calendars]="g.calendars" [resources]="g.resources" [scheduler]="g.scheduler" [readOnly]="g.readOnly" [columns]="g.columns" [gridWidth]="g.gridWidth" [editor]="g.editor" [label]="g.label" [locale]="g.locale" [zone]="g.zone" [today]="g.today" />
    <fs-grid [source]="h.source" [query]="h.query" [columns]="h.columns" [cellSelection]="h.cellSelection" [label]="h.label" [rowHeight]="h.rowHeight" />
    <fs-scheduler [store]="t.store" [fields]="t.fields" [writer]="t.writer" [title]="t.title" [filter]="t.filter" [resources]="t.resources" [view]="t.view" [date]="t.date" [zone]="t.zone" [locale]="t.locale" [calendar]="t.calendar" [label]="t.label" [now]="t.now" />
  `,
})
class App {
  readonly g = gantt;
  readonly h = hours;
  readonly t = team;
  @ViewChild(Gantt) gantt?: Gantt<Task, Person>;
  @ViewChild(Grid) grid?: Grid<WorkRow>;
  @ViewChild(Scheduler) scheduler?: Scheduler<Task, Person>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('root') as HTMLElement).instance;
  performance.mark('fs:first-render');
  for (const name of ['gantt', 'grid', 'scheduler'] as const) Object.defineProperty(window, name, { get: () => app[name]?.engine, configurable: true });
});
