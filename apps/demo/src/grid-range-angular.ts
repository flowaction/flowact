/**
 * Grid range mode, Angular: the vanilla range page's server and options through the Angular wrapper, with `support` as
 * an input.
 */
import { Component, ViewChild, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import type { QuerySupport } from '@flowact/data';
import { Grid } from '@flowact/angular';
import type { Grid as GridEngine } from '@flowact/grid';
import { connection, options, server, store, support as initial, type GridRangeDemo, type Item } from './grid-range-setup.ts';

performance.mark('fs:render-start');

@Component({
  selector: 'fs-grid-range-demo',
  imports: [Grid],
  template: `
    <fs-grid [source]="o.source" [columns]="o.columns" [query]="o.query" [connection]="o.connection" [support]="support()"
             [label]="o.label" [headerFilters]="o.headerFilters" />
  `,
})
class App {
  readonly o = options;
  readonly support = signal<QuerySupport>(initial);
  @ViewChild(Grid) grid?: Grid<Item>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('root') as HTMLElement).instance;
  performance.mark('fs:first-render');
  const demo: GridRangeDemo = {
    support: (next) => {
      app.support.set(next);
      appRef.tick();
    },
  };
  const engine = (): GridEngine<Item> | null | undefined => app.grid?.engine;
  Object.defineProperty(window, 'grid', { get: engine, configurable: true });
  Object.assign(window, { store, connection, server, demo });
});
