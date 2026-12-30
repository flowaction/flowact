/**
 * Scheduler period mode, Angular: the vanilla period page's server and options through the Angular wrapper, with
 * `connection` as an input.
 */
import { Component, ViewChild, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Scheduler } from '@flowact/angular';
import type { Scheduler as SchedulerEngine } from '@flowact/scheduler';
import { options, reconnect } from './scheduler-period-setup.ts';
import type { Ev } from './scheduler-scenario.ts';

performance.mark('fs:render-start');

@Component({
  selector: 'fs-scheduler-period-demo',
  imports: [Scheduler],
  template: `
    <fs-scheduler [store]="o.store" [fields]="o.fields" [writer]="o.writer" [title]="o.title" [date]="o.date" [zone]="o.zone"
                  [now]="o.now" [locale]="o.locale" [label]="o.label" [connection]="connection()" />
  `,
})
class App {
  readonly o = options;
  readonly connection = signal(options.connection);
  @ViewChild(Scheduler) scheduler?: Scheduler<Ev>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('root') as HTMLElement).instance;
  performance.mark('fs:first-render');
  const engine = (): SchedulerEngine | null | undefined => app.scheduler?.engine;
  Object.defineProperty(window, 'scheduler', { get: engine, configurable: true });
  Object.assign(window, {
    demo: {
      reconnect: () => {
        app.connection.set(reconnect());
        appRef.tick();
      },
    },
  });
});
