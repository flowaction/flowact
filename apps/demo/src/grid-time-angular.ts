/**
 * Grid with time fields, Angular: the time column pages' options through the Angular wrapper, with `zone` and
 * `timeEditorMessages` as inputs.
 */
import { Component, ViewChild, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Grid } from '@flowact/angular';
import type { Grid as GridEngine, GridOptions } from '@flowact/grid';
import { options, store, type GridTimeDemo, type Issue } from './grid-time-setup.ts';

performance.mark('fs:render-start');

@Component({
  selector: 'fs-grid-time-demo',
  imports: [Grid],
  template: `<fs-grid [source]="o.source" [columns]="o.columns" [zone]="zone()" [label]="o.label" [headerFilters]="o.headerFilters"
                      [calendar]="o.calendar" [timeEditorMessages]="timeEditorMessages()"
                      [locale]="o.locale" [hourCycle]="o.hourCycle" [calendarSystem]="o.calendarSystem" />`,
})
class App {
  readonly o = options;
  readonly zone = signal<string>(options.zone);
  readonly timeEditorMessages = signal<GridOptions<Issue>['timeEditorMessages']>(options.timeEditorMessages);
  @ViewChild(Grid) grid?: Grid<Issue>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('root') as HTMLElement).instance;
  performance.mark('fs:first-render');
  const demo: GridTimeDemo = {
    zone: (next) => {
      app.zone.set(next);
      appRef.tick();
    },
    timeEditorMessages: (next) => {
      app.timeEditorMessages.set(next);
      appRef.tick();
    },
  };
  const engine = (): GridEngine<Issue> | null | undefined => app.grid?.engine;
  Object.defineProperty(window, 'grid', { get: engine, configurable: true });
  Object.assign(window, { store, demo });
});
