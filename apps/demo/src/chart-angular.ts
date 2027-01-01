/**
 * Chart demo, Angular: the vanilla page's data and options through the Angular wrapper, with `data` and `zone` as inputs.
 */
import { Component, ViewChild, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Chart } from '@flowact/angular';
import type { Chart as ChartEngine } from '@flowact/chart';
import { addPeriod, data, onData, onPeriods, options, ready, record, store, type ChartDemo, type Row } from './chart-setup.ts';

await ready;

performance.mark('fs:render-start');

@Component({
  selector: 'fs-chart-demo',
  imports: [Chart],
  template: `<fs-chart [data]="data()" [zone]="zone()" [locale]="o.locale" [hourCycle]="o.hourCycle" [calendarSystem]="o.calendarSystem" [weekStart]="o.weekStart" [label]="o.label" [messages]="o.messages" [now]="o.now" [today]="o.today" [areas]="periods()" [rangeButtons]="periods()" [zoom]="o.zoom" [brush]="o.brush" (brush)="o.onBrush?.($event)" (press)="o.onPress?.($event)" (menu)="o.onMenu?.($event)" />`,
})
class App {
  readonly o = options;
  readonly data = signal(data());
  readonly zone = signal(options.zone);
  readonly periods = signal(options.areas);
  @ViewChild(Chart) chart?: Chart<Row>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('root') as HTMLElement).instance;
  performance.mark('fs:first-render');
  onData((d) => {
    app.data.set(d);
    appRef.tick();
  });
  onPeriods((p) => {
    app.periods.set(p);
    appRef.tick();
  });
  const demo: ChartDemo = {
    record,
    addPeriod,
    setZone(z) {
      app.zone.set(z);
      appRef.tick();
    },
    unmount: () => appRef.destroy(),
  };
  const engine = (): ChartEngine<Row> | null | undefined => app.chart?.engine;
  Object.defineProperty(window, 'chart', { get: engine, configurable: true });
  Object.assign(window, { store, demo });
});
