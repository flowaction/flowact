/**
 * Timeline view demo, Angular: the vanilla page's tasks and options through the Angular wrapper, with `preset`, `date`,
 * and `calendar` as inputs.
 */
import { Component, ViewChild, computed, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { TimelineView, TimelineViewItem, TimelineViewTooltip } from '@flowact/angular';
import type { WallTime } from '@flowact/recurrence';
import type { TimelinePreset, TimelineView as TimelineEngine, TimelineViewTooltipContext } from '@flowact/timeline-view';
import type { Period, Task } from './timeline-view-scenario.ts';
import { ALL_DAY, allDayAgain, changes, freshLength, itemText, onOpen, onSelectionChange, opens, options, periods, persons, selections, server, store, titleHas, tooltipText, type TimelineViewDemo } from './timeline-view-setup.ts';
import { menuHandler } from './menu-demo.ts';

performance.mark('fs:render-start');

@Component({
  selector: 'fs-timeline-view-demo',
  imports: [TimelineView, TimelineViewItem, TimelineViewTooltip],
  template: `
    <fs-timeline-view [store]="o.store" [fields]="o.fields" [title]="o.title" [lanes]="o.lanes" [periods]="o.periods" [zone]="o.zone" [locale]="o.locale" [hourCycle]="o.hourCycle" [calendarSystem]="o.calendarSystem" [connection]="o.connection" [messages]="o.messages"
                      [calendar]="calendar()" [label]="label()" [toolbar]="toolbar()" [filter]="filter()" [hideNonWorking]="o.hideNonWorking" [load]="o.load" [defaultDuration]="length()" [itemColor]="o.itemColor" [preset]="preset()" [date]="date()" [selection]="selection()" (selectionChange)="onSelectionChange($event)" (open)="onOpen($event)" [dropIn]="o.dropIn" (menu)="onMenu($event)" (presetChange)="onPreset($event)" (dateChange)="onDate($event)">
      @if (o.itemContent) {
        <!-- \`?itemContent\` draws an item through the wrapper's own template, not the core option, so mountTemplate is what runs. -->
        <ng-template fsTimelineViewItem let-record><span>{{ text(record) }}</span></ng-template>
      }
      @if (o.tooltip) {
        <!-- \`?tooltip\` draws the box through the wrapper's own template, not the core option, so mountTemplate is what runs. -->
        <ng-template fsTimelineViewTooltip let-record let-item="item" let-anchor="anchor">{{ tip(record, item, anchor) }}</ng-template>
      }
    </fs-timeline-view>
  `,
})
class App {
  readonly o = options;
  readonly preset = signal(options.preset);
  readonly date = signal(options.date);
  readonly calendar = signal(options.calendar);
  readonly label = signal<string | undefined>(undefined);
  readonly toolbar = signal(options.toolbar);
  readonly filter = signal(options.filter);
  readonly selection = signal(options.selection);
  readonly onSelectionChange = onSelectionChange;
  readonly onOpen = onOpen;
  readonly onMenu = menuHandler;
  readonly tick = signal(0);
  readonly length = computed(() => freshLength(this.tick()));
  @ViewChild(TimelineView) timeline?: TimelineView<Task, unknown, Period>;
  text(record: Task): string {
    return itemText({ record });
  }
  tip(record: Task, item: TimelineViewTooltipContext<Task>['item'], anchor: HTMLElement): string {
    return tooltipText({ record, item, anchor });
  }
  onPreset(p: TimelinePreset): void {
    options.onPresetChange?.(p);
    this.preset.set(p);
  }
  onDate(d: WallTime): void {
    options.onDateChange?.(d);
    this.date.set(d);
  }
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('root') as HTMLElement).instance;
  performance.mark('fs:first-render');
  const demo: TimelineViewDemo = {
    show(p, d) {
      app.preset.set(p);
      app.date.set(d);
      appRef.tick();
    },
    allDay(same) {
      app.calendar.set(same ? allDayAgain() : ALL_DAY);
      appRef.tick();
    },
    filter(text) {
      app.filter.set(titleHas(text));
      appRef.tick();
    },
    selection(ids) {
      app.selection.set(ids);
      appRef.tick();
    },
    label() {
      app.label.set('Renamed');
      appRef.tick();
    },
    toolbar(on) {
      app.toolbar.set(on);
      appRef.tick();
    },
    bump() {
      app.tick.update((t) => t + 1);
      appRef.tick();
    },
    unmount: () => appRef.destroy(),
  };
  const engine = (): TimelineEngine | null | undefined => app.timeline?.engine;
  Object.defineProperty(window, 'timeline', { get: engine, configurable: true });
  Object.assign(window, { store, persons, periods, changes, selections, opens, server, demo });
});
