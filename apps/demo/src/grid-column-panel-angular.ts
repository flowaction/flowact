/** The column panel, Angular: `[(columnState)]` of the panel and of the grid on one signal. */
import { Component, ViewChild, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { ColumnPanel, Grid } from '@flowact/angular';
import type { ColumnState, Grid as GridEngine } from '@flowact/grid';
import { options, panelOptions, saved, store, type GridColumnPanelDemo, type Order } from './grid-column-panel-setup.ts';

performance.mark('fs:render-start');

@Component({
  selector: 'fs-grid-column-panel-demo',
  imports: [ColumnPanel, Grid],
  template: `<fs-column-panel [columns]="p.columns" [firstState]="p.firstState" [messages]="p.messages" [(columnState)]="state" />
             <fs-grid [source]="o.source" [columns]="o.columns" [label]="o.label" [checkboxSelection]="o.checkboxSelection"
                      [bands]="o.bands" [(columnState)]="state" />`,
})
class App {
  readonly o = options;
  readonly p: typeof panelOptions & { readonly firstState?: ColumnState; readonly messages?: { readonly showAllColumns: string } } = panelOptions;
  readonly state = signal<ColumnState | undefined>(saved);
  @ViewChild(Grid) grid?: Grid<Order>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('app') as HTMLElement).instance;
  performance.mark('fs:first-render');
  const demo: GridColumnPanelDemo = {
    current: () => app.state(),
    set(next) {
      app.state.set(next);
      appRef.tick();
    },
  };
  const engine = (): GridEngine<Order> | null | undefined => app.grid?.engine;
  Object.defineProperty(window, 'grid', { get: engine, configurable: true });
  Object.assign(window, { store, demo });
});
