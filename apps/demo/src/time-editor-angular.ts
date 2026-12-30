/**
 * Time value editor, Angular: the time value editor pages' values (time-editor-setup.ts) bound to the Angular editors
 * with `[(value)]`. Save writes the bound values.
 */
import { ChangeDetectorRef, Component } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { DurationEditor, RecurrenceEditor, TimeEditor, TimeRangeEditor } from '@flowact/angular';
import { changed, DURATION_KEYS, mountPage, options, RANGE_KEYS, retune, TIME_KEYS, values, type TimeEditorDemo, type Values } from './time-editor-setup.ts';

performance.mark('fs:render-start');

@Component({
  selector: 'fs-time-editor-demo',
  imports: [TimeEditor, TimeRangeEditor, DurationEditor, RecurrenceEditor],
  template: `
    @for (k of times; track k) {
      @let o = options.times[k];
      <p>
        <span>{{ o.label }}</span>
        <fs-time-editor [(value)]="v.times[k]" (valueChange)="changed()" [label]="o.label" [dateOnly]="o.dateOnly" [zone]="o.zone" [recordZone]="o.recordZone" [readOnly]="o.readOnly" [step]="o.step" [picker]="o.picker" [dateGrid]="o.dateGrid" [decorate]="o.decorate" [shortcuts]="o.shortcuts" [floating]="o.floating" [calendar]="o.calendar" [locale]="o.locale" [hourCycle]="o.hourCycle" [calendarSystem]="o.calendarSystem" [weekStart]="o.weekStart" [weekNumbering]="o.weekNumbering" [messages]="o.messages" />
      </p>
    }
    @for (k of ranges; track k) {
      @let o = options.ranges[k];
      <p>
        <span>{{ o.label }}</span>
        <fs-time-range-editor [(value)]="v.ranges[k]" (valueChange)="changed()" [label]="o.label" [dateOnly]="o.dateOnly" [zone]="o.zone" [recordZone]="o.recordZone" [readOnly]="o.readOnly" [step]="o.step" [picker]="o.picker" [dateGrid]="o.dateGrid" [decorate]="o.decorate" [months]="o.months" [shortcuts]="o.shortcuts" [floating]="o.floating" [calendar]="o.calendar" [locale]="o.locale" [hourCycle]="o.hourCycle" [calendarSystem]="o.calendarSystem" [weekStart]="o.weekStart" [weekNumbering]="o.weekNumbering" [messages]="o.messages" />
      </p>
    }
    @for (k of durations; track k) {
      @let o = $any(options.durations[k]);
      <p>
        <span>{{ o.label }}</span>
        <fs-duration-editor [(value)]="v.durations[k]" (valueChange)="changed()" [label]="o.label" [basis]="o.basis" [hoursPerDay]="o.hoursPerDay" [daysPerWeek]="o.daysPerWeek" [readOnly]="o.readOnly" [messages]="o.messages" />
      </p>
    }
    @let r = options.repeat;
    <fs-recurrence-editor [(value)]="v.repeat" (valueChange)="changed()" [label]="r.label" [start]="r.start" [zone]="r.zone" [floating]="$any(r).floating" [calendar]="$any(r).calendar" [readOnly]="$any(r).readOnly" [messages]="$any(r).messages" />
  `,
})
class App {
  options = options;
  readonly changed = changed;
  readonly times = TIME_KEYS;
  readonly ranges = RANGE_KEYS;
  readonly durations = DURATION_KEYS;
  v: { -readonly [K in keyof Values]: Values[K] } = values();
}

void createApplication().then((appRef) => {
  const ref = appRef.bootstrap(App, document.getElementById('root') as HTMLElement);
  const app = ref.instance;
  mountPage(() => app.v);
  performance.mark('fs:first-render');
  // Components are OnPush by default and the app is zoneless, so a field set from outside needs the view marked.
  const refresh = () => {
    ref.injector.get(ChangeDetectorRef).markForCheck();
    appRef.tick();
  };
  const demo: TimeEditorDemo = {
    set: (next) => {
      app.v = { ...next };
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
