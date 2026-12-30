/**
 * Grid to chart, Angular: the grid's selection outputs set the chart's `data` input.
 */
import { Component, ViewChild, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Chart, Grid } from '@flowact/angular';
import { chartOptions, gridOptions, link, store, type Issue } from './grid-chart-setup.ts';

performance.mark('fs:render-start');

@Component({
  selector: 'fs-grid-chart-demo',
  imports: [Grid, Chart],
  template: `<div class="grid"><fs-grid [source]="g.source" [columns]="g.columns" [zone]="g.zone" [label]="g.label" [headerFilters]="g.headerFilters" [cellSelection]="g.cellSelection"
                      (selectionChange)="update()" (rowsChange)="update()" (columnStateChange)="update()" /></div>
             <fs-chart [data]="data()" [zone]="c.zone" [label]="c.label" [today]="c.today" />`,
})
class App {
  readonly g = gridOptions;
  readonly c = chartOptions;
  readonly data = signal(chartOptions.data);
  @ViewChild(Grid) grid?: Grid<Issue>;
  @ViewChild(Chart) chart?: Chart<Issue>;
  update(): void {
    const g = this.grid?.engine;
    if (g) this.data.set(link(g));
  }
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('root') as HTMLElement).instance;
  performance.mark('fs:first-render');
  Object.defineProperty(window, 'grid', { get: () => app.grid?.engine, configurable: true });
  Object.defineProperty(window, 'chart', { get: () => app.chart?.engine, configurable: true });
  Object.assign(window, { store });
});
