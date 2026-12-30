/** The filter tree panel, Angular: the panel and the grid share one `where` signal, the panel through `[(where)]`. */
import { Component, ViewChild, computed, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { FilterPanel, Grid } from '@flowact/angular';
import type { FilterNode, Grid as GridEngine } from '@flowact/grid';
import { options, server, store, whereState, type GridFilterPanelDemo, type Item } from './grid-range-setup.ts';

performance.mark('fs:render-start');

@Component({
  selector: 'fs-grid-filter-panel-demo',
  imports: [FilterPanel, Grid],
  template: `<fs-filter-panel [columns]="o.columns" [support]="o.support" [(where)]="where" />
             <fs-grid [source]="o.source" [columns]="o.columns" [query]="o.query" [connection]="o.connection" [support]="o.support"
                      [label]="o.label" [headerFilters]="o.headerFilters" [columnState]="state()" />`,
})
class App {
  readonly o = options;
  readonly where = signal<FilterNode | undefined>(undefined);
  readonly state = computed(() => whereState(this.where()));
  @ViewChild(Grid) grid?: Grid<Item>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('app') as HTMLElement).instance;
  performance.mark('fs:first-render');
  const demo: GridFilterPanelDemo = {
    current: () => app.where(),
    set(next) {
      app.where.set(next);
      appRef.tick();
    },
  };
  const engine = (): GridEngine<Item> | null | undefined => app.grid?.engine;
  Object.defineProperty(window, 'grid', { get: engine, configurable: true });
  Object.assign(window, { store, server, demo });
});
