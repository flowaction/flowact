/**
 * Pivot with its settings panel, Angular: the panel and the grid share `pivot` and `columnState` signals, the panel
 * through two-way bindings.
 */
import { Component, ViewChild, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Grid, PivotPanel } from '@flowact/angular';
import type { ColumnState, Grid as GridEngine, GridPivot } from '@flowact/grid';
import { moreValues, options, store, type GridPivotPanelDemo, type Task } from './grid-pivot-setup.ts';

performance.mark('fs:render-start');

@Component({
  selector: 'fs-grid-pivot-panel-demo',
  imports: [Grid, PivotPanel],
  template: `<fs-pivot-panel [columns]="o.columns" [moreValues]="more" [(pivot)]="pivot" [(columnState)]="columnState" [locale]="o.locale" [calendarSystem]="o.calendarSystem" />
             <fs-grid [source]="o.source" [columns]="o.columns" [pivot]="pivot()" [pivotEngine]="o.pivotEngine" [label]="o.label"
                      [columnState]="columnState()" (columnStateChange)="columnState.set($event)"
                      [locale]="o.locale" [hourCycle]="o.hourCycle" [calendarSystem]="o.calendarSystem" />`,
})
class App {
  readonly o = options;
  readonly more = moreValues;
  readonly pivot = signal<GridPivot>(options.pivot);
  readonly columnState = signal<ColumnState | undefined>(undefined);
  @ViewChild(Grid) grid?: Grid<Task>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('app') as HTMLElement).instance;
  performance.mark('fs:first-render');
  const demo: GridPivotPanelDemo = { current: () => app.pivot() };
  const engine = (): GridEngine<Task> | null | undefined => app.grid?.engine;
  Object.defineProperty(window, 'grid', { get: engine, configurable: true });
  Object.assign(window, { store, demo });
});
