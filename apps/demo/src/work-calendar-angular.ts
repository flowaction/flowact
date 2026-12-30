/**
 * Work calendar editor, Angular: the work calendar editor pages' value (work-calendar-setup.ts) bound to the Angular
 * editor with `[(value)]`. Save writes the bound value.
 */
import { ChangeDetectorRef, Component } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { WorkCalendarEditor } from '@flowact/angular';
import type { CalendarSpec } from '@flowact/scheduling';
import { changed, mountPage, options, retune, value, type WorkCalendarDemo } from './work-calendar-setup.ts';

performance.mark('fs:render-start');

@Component({
  selector: 'fs-work-calendar-demo',
  imports: [WorkCalendarEditor],
  template: `
    @let o = options;
    <fs-work-calendar-editor
      [(value)]="v"
      (valueChange)="changed()"
      [label]="o.label"
      [readOnly]="o.readOnly"
      [locale]="o.locale"
      [hourCycle]="o.hourCycle"
      [calendarSystem]="o.calendarSystem"
      [weekStart]="o.weekStart"
      [weekNumbering]="o.weekNumbering"
      [dateGrid]="o.dateGrid"
      [icons]="o.icons"
      [messages]="o.messages"
    />
  `,
})
class App {
  options = options;
  readonly changed = changed;
  v: CalendarSpec = value();
}

void createApplication().then((appRef) => {
  const ref = appRef.bootstrap(App, document.getElementById('root') as HTMLElement);
  const app = ref.instance;
  mountPage(() => app.v);
  performance.mark('fs:first-render');
  // Components are OnPush by default and the app is zoneless, so a value set from outside needs the view marked.
  const refresh = () => {
    ref.injector.get(ChangeDetectorRef).markForCheck();
    appRef.tick();
  };
  const demo: WorkCalendarDemo = {
    set: (next) => {
      app.v = next;
      refresh();
    },
    retune: (change) => {
      app.options = retune(change);
      refresh();
    },
    unmount: () => appRef.destroy(),
  };
  Object.assign(window, { demo });
});
