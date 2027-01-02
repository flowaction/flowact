/**
 * Gantt demo, Angular: the Gantt page's scenario with Days cells from an `fsGridCell` template that
 * inject a value provided above the Gantt. A span inside `fs-gantt` is content the component does not
 * draw.
 */
import { Component, InjectionToken, Input, ViewChild, inject, signal, type OnDestroy, type OnInit } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Gantt, GanttBar, GanttTooltip, GridCell } from '@flowact/angular';
import type { Scalar } from '@flowact/data';
import type { Gantt as GanttEngine, GanttTooltipContext } from '@flowact/gantt';
import type { ScheduleCalendars } from '@flowact/scheduling';
import { menuHandler } from './menu-demo.ts';
import { barText, columnStates, daysText, inlinePage, inlineZoomLevels, levelButtons, liveColor, liveLock, liveLog, livePage, log, onCollapsedChange, onColumnStateChange, onLinkSelectionChange, onLoadSelectionChange, onOpen, onSelectionChange, onZoomChange, opens, options, previews, scheduler, selections, store, tooltipText, zooms, type GanttDemo, type Row } from './gantt-setup.ts';

const PARENT = new InjectionToken<string>('parent-value');

@Component({
  selector: 'fs-days-cell',
  template: '<span [attr.data-parent]="parent">{{ text() }}</span>',
})
class DaysCell implements OnInit, OnDestroy {
  @Input() value: Scalar = null;
  readonly parent = inject(PARENT);
  text(): string {
    return daysText(this.value);
  }
  ngOnInit(): void {
    log.mounted++;
  }
  ngOnDestroy(): void {
    log.unmounted++;
  }
}

performance.mark('fs:render-start');

@Component({
  selector: 'fs-gantt-demo',
  imports: [Gantt, GanttBar, GanttTooltip, GridCell, DaysCell],
  providers: [{ provide: PARENT, useValue: 'parent' }],
  template: `
    <fs-gantt [store]="o.store" [fields]="o.fields" [calendar]="cals().calendar" [calendars]="cals().calendars" [resources]="o.resources" [inheritCalendar]="o.inheritCalendar" [columns]="columns()" [treeColumn]="o.treeColumn"
              [columnState]="columnState()" (columnStateChange)="onColumnStateChange($event)" (zoomChange)="onZoomChange($event)" [selection]="selection()" (selectionChange)="onSelectionChange($event)" (open)="onOpen($event)" (menu)="onMenu($event)" [collapsed]="collapsed()" (collapsedChange)="onCollapsedChange($event)" [linkSelection]="o.linkSelection" (linkSelectionChange)="onLinkSelectionChange($event)" [loadSelection]="o.loadSelection" (loadSelectionChange)="onLoadSelectionChange($event)" [label]="o.label" [gridWidth]="o.gridWidth" [zoom]="zoom()" [critical]="critical()" [slack]="o.slack" [constraints]="o.constraints" [conflictChoices]="o.conflictChoices" [hideNonWorking]="hideNonWorking()" [decimalDuration]="o.decimalDuration" [project]="o.project"
              [zone]="o.zone" [locale]="o.locale" [hourCycle]="o.hourCycle" [calendarSystem]="o.calendarSystem" [now]="o.now" [today]="o.today" [markers]="markers()" [statusDate]="statusDate()" [layers]="layers()" [alternative]="alternative()" [baselines]="baselines()" [scheduler]="o.scheduler" [summaryDates]="o.summaryDates" [groupBy]="o.groupBy" [messages]="messages()" [gridMessages]="o.gridMessages"
              [timeEditorMessages]="timeEditorMessages()" [create]="o.create" [clipboard]="o.clipboard" [totals]="o.totals" [overview]="o.overview" [barJumps]="o.barJumps" [stickyContent]="o.stickyContent" [createCopy]="o.createCopy" [editor]="o.editor" [dropIn]="o.dropIn" [readOnly]="o.readOnly" [connection]="o.connection" [barColor]="barColor()" [readOnly]="readOnlyProp()" [zoomLevels]="levels()">
      <ng-template fsGridCell="duration" let-value><fs-days-cell [value]="value" /></ng-template>
      @if (o.barContent) {
        <!-- \`?barContent\` draws a bar through the wrapper's own template, not the core option, so mountTemplate is what runs. -->
        <ng-template fsGanttBar let-record let-info="info"><span [attr.data-parent]="parent">{{ text(record, info) }}</span></ng-template>
      }
      @if (o.tooltip) {
        <!-- \`?tooltip\` draws the box through the wrapper's own template, not the core option, so mountTemplate is what runs. -->
        <ng-template fsGanttTooltip let-record let-info="info" let-anchor="anchor">{{ tip(record, info, anchor) }}</ng-template>
      }
      <span class="projected">not drawn</span>
    </fs-gantt>
  `,
})
class App {
  readonly o = options;
  readonly parent = inject(PARENT);
  text(record: Row, info: { progress?: number }): string {
    return barText({ record, info });
  }
  tip(record: Row, info: GanttTooltipContext<Row>['info'], anchor: HTMLElement): string {
    return tooltipText({ record, info, anchor });
  }
  readonly zoom = signal(options.zoom);
  readonly columnState = signal(options.columnState);
  readonly selection = signal(options.selection);
  readonly markers = signal(options.markers);
  readonly statusDate = signal(options.statusDate);
  readonly layers = signal(options.layers);
  readonly alternative = signal(options.alternative ?? null);
  readonly baselines = signal(options.baselines);
  readonly collapsed = signal(options.collapsed);
  readonly cals = signal<ScheduleCalendars>({ calendar: options.calendar, ...(options.calendars && { calendars: options.calendars }) });
  readonly columns = signal(options.columns);
  readonly timeEditorMessages = signal(options.timeEditorMessages);
  readonly messages = signal(options.messages);
  readonly onColumnStateChange = onColumnStateChange;
  readonly onZoomChange = onZoomChange;
  readonly onSelectionChange = onSelectionChange;
  readonly onOpen = onOpen;
  readonly onMenu = menuHandler;
  readonly onCollapsedChange = onCollapsedChange;
  readonly onLinkSelectionChange = onLinkSelectionChange;
  readonly onLoadSelectionChange = onLoadSelectionChange;
  // `?live`: `critical` and `hideNonWorking` from signals. `barColor` is a method, so change detection hands the
  // Gantt a new function every run, as an inline one does in the other frameworks.
  readonly liveCritical = signal(Boolean(options.critical));
  readonly liveHide = signal(Boolean(options.hideNonWorking));
  readonly color = signal('teal');
  readonly locked = signal<readonly string[]>([]);
  /** Reading it in `barColor` is what makes `bump` run the template again with a new function and nothing else changed. */
  readonly tick = signal(0);
  critical(): typeof options.critical {
    return livePage ? this.liveCritical() : options.critical;
  }
  hideNonWorking(): boolean | undefined {
    return livePage ? this.liveHide() : options.hideNonWorking;
  }
  barColor(): ((record: Row) => string | undefined) | undefined {
    return livePage ? (this.tick(), liveColor(this.color())) : options.barColor;
  }

  readOnlyProp(): boolean | ((record: Row) => boolean) | undefined {
    return livePage ? (this.tick(), liveLock(this.locked())) : this.o.readOnly;
  }

  /** `?inline`: the same levels in a new array on every change detection, read with `tick` so `bump` passes one. */
  levels(): typeof options.zoomLevels {
    return inlinePage ? (this.tick(), inlineZoomLevels()) : options.zoomLevels;
  }
  @ViewChild(Gantt) gantt?: Gantt<Row>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('root') as HTMLElement).instance;
  // Bootstrap renders synchronously, cells included.
  performance.mark('fs:first-render');
  const engine = (): GanttEngine | null | undefined => app.gantt?.engine;
  document.getElementById('zoom-in')!.addEventListener('click', () => engine()?.zoomIn());
  document.getElementById('zoom-out')!.addEventListener('click', () => engine()?.zoomOut());
  /** Applies a change now, as the React page's flushSync does. */
  const now = (change: () => void): void => {
    change();
    appRef.tick();
  };
  const demo: GanttDemo = {
    zoom: (name) => now(() => app.zoom.set(name)),
    columnState: (s) => now(() => app.columnState.set(s)),
    selection: (ids) => now(() => app.selection.set(ids)),
    markers: (m) => now(() => app.markers.set(m)),
    statusDate: (at) => now(() => app.statusDate.set(at)),
    layers: (l) => now(() => app.layers.set(l)),
    alternative: (a) => now(() => app.alternative.set(a)),
    baselines: (b) => now(() => app.baselines.set(b)),
    collapsed: (rows) => now(() => app.collapsed.set(rows)),
    calendars: (c) => now(() => app.cals.set(c)),
    columns: (n) => now(() => app.columns.set(options.columns.slice(0, n))),
    timeEditorMessages: (m) => now(() => app.timeEditorMessages.set(m)),
    messages: (m) => now(() => app.messages.set(m)),
    critical: (on) => now(() => app.liveCritical.set(on)),
    hideNonWorking: (on) => now(() => app.liveHide.set(on)),
    barColor: (c) => now(() => app.color.set(c)),
    readOnly: (ids) => now(() => app.locked.set(ids)),
    bump: () => now(() => app.tick.update((t) => t + 1)),
    unmount: () => appRef.destroy(),
  };
  levelButtons(demo.alternative);
  Object.defineProperty(window, 'gantt', { get: engine, configurable: true });
  Object.assign(window, { store, scheduler, previews, log, liveLog, columnStates, zooms, selections, opens, demo });
});
