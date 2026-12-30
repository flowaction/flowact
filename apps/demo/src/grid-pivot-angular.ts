/**
 * Pivot, Angular: the pivot pages' options through the Angular wrapper, with `pivot` as an input.
 */
import { Component, ViewChild, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Grid } from '@flowact/angular';
import type { Grid as GridEngine, GridPivot } from '@flowact/grid';
import { options, store, type GridPivotDemo, type Task } from './grid-pivot-setup.ts';

performance.mark('fs:render-start');

@Component({
  selector: 'fs-grid-pivot-demo',
  imports: [Grid],
  template: `<fs-grid [source]="o.source" [columns]="o.columns" [pivot]="pivot()" [pivotEngine]="o.pivotEngine" [label]="o.label"
                      [locale]="o.locale" [hourCycle]="o.hourCycle" [calendarSystem]="o.calendarSystem" />`,
})
class App {
  readonly o = options;
  readonly pivot = signal<GridPivot>(options.pivot);
  @ViewChild(Grid) grid?: Grid<Task>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('root') as HTMLElement).instance;
  performance.mark('fs:first-render');
  const demo: GridPivotDemo = {
    pivot: (next) => {
      app.pivot.set(next);
      appRef.tick();
    },
  };
  const engine = (): GridEngine<Task> | null | undefined => app.grid?.engine;
  Object.defineProperty(window, 'grid', { get: engine, configurable: true });
  Object.assign(window, { store, demo });
});
