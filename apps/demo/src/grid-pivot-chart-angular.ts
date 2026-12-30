/**
 * Pivot to chart, Angular: the grid's `rowsChange` output, and a call after the grid a new `pivot` makes, set the chart's
 * `data` input.
 */
import { ApplicationRef, Component, ViewChild, inject, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Chart, Grid } from '@flowact/angular';
import type { GridPivot, PivotPoint } from '@flowact/grid';
import { chartOptions, gridOptions, link, PIVOT, store, type PivotChartDemo, type Task } from './grid-pivot-chart-setup.ts';

performance.mark('fs:render-start');

@Component({
  selector: 'fs-grid-pivot-chart-demo',
  imports: [Grid, Chart],
  template: `<div class="grid"><fs-grid [source]="g.source" [columns]="g.columns" [pivot]="pivot()" [pivotEngine]="g.pivotEngine" [label]="g.label"
                      [headerFilters]="g.headerFilters" [locale]="g.locale" [hourCycle]="g.hourCycle" [calendarSystem]="g.calendarSystem" (rowsChange)="update()" /></div>
             <fs-chart [data]="data()" [label]="c.label" [today]="c.today" />`,
})
class App {
  readonly g = gridOptions;
  readonly c = chartOptions;
  readonly pivot = signal<GridPivot>(PIVOT);
  readonly data = signal(chartOptions.data);
  readonly app = inject(ApplicationRef);
  @ViewChild(Grid) grid?: Grid<Task>;
  @ViewChild(Chart) chart?: Chart<PivotPoint>;
  update(): void {
    const g = this.grid?.engine;
    if (g) this.data.set(link(g));
  }
  /** The input change makes a new grid in this tick, so its series is read after it. */
  show(next: GridPivot): void {
    this.pivot.set(next);
    this.app.tick();
    this.update();
  }
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('root') as HTMLElement).instance;
  app.update();
  appRef.tick();
  performance.mark('fs:first-render');
  const demo: PivotChartDemo = { pivot: (next) => app.show(next) };
  Object.defineProperty(window, 'grid', { get: () => app.grid?.engine, configurable: true });
  Object.defineProperty(window, 'chart', { get: () => app.chart?.engine, configurable: true });
  Object.assign(window, { store, demo });
});
