/**
 * Scheduler demo, Angular: the scheduler page's scenario through the Angular wrapper, with `view` and `date` as inputs
 * that follow the user's navigation. `?content=app` renders event content from an `fsSchedulerEvent` template as
 * components that inject a value provided above, and `?editor=custom` replaces the event editor with an Angular
 * one-textarea editor of the title that injects the same value. `?editor=custom&factory` passes the vanilla page's core
 * factory as `editorFactory` instead. A span inside `fs-scheduler` is content the component does not draw.
 */
import { Component, EventEmitter, InjectionToken, Input, Output, ViewChild, inject, signal, type OnDestroy, type OnInit } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Scheduler, SchedulerEvent, SchedulerResource, SchedulerTooltip } from '@flowact/angular';
import type { WallTime } from '@flowact/recurrence';
import type { Scheduler as SchedulerEngine, SchedulerTooltipContext, SchedulerView } from '@flowact/scheduler';
import { LUNCH } from './scheduler-scenario.ts';
import { APP_VALUE, appContent, contentLog, customEditor, domEditor, editorLog, factoryEditor, inlineHours, inlinePage, inlineViews, lunchAgain, navLog, onOpen, onSelectionChange, opens, options, otherOptions, regrouped, resourceText, richHeader, selections, shoutedResources, titleHas, unhidden, store, tooltipText, txLog, type Row, type SchedulerDemo } from './scheduler-setup.ts';
import { menuHandler } from './menu-demo.ts';

const APP = new InjectionToken<string>('app-value');

@Component({
  selector: 'fs-event-content',
  template: '<span [attr.data-parent]="parent">{{ title(record) }}</span>',
})
class EventContent implements OnInit, OnDestroy {
  @Input({ required: true }) record!: Row;
  readonly parent = inject(APP);
  readonly title = options.title;
  ngOnInit(): void {
    contentLog.mounted++;
  }
  ngOnDestroy(): void {
    contentLog.unmounted++;
  }
}

@Component({
  selector: 'fs-title-editor',
  template: '<textarea name="title" aria-label="Title" data-editor="angular" [attr.data-parent]="parent" [value]="start" (input)="input($event)"></textarea>',
})
class TitleEditor implements OnInit, OnDestroy {
  @Input({ required: true }) record!: Row;
  @Output() readonly change = new EventEmitter<Partial<Row>>();
  readonly parent = inject(APP);
  start = '';
  ngOnInit(): void {
    this.start = options.title(this.record);
  }
  ngOnDestroy(): void {
    editorLog.destroyed++;
  }
  input(e: Event): void {
    this.change.emit({ title: (e.target as HTMLTextAreaElement).value });
  }
}

performance.mark('fs:render-start');

@Component({
  selector: 'fs-scheduler-demo',
  imports: [Scheduler, SchedulerEvent, SchedulerResource, SchedulerTooltip, EventContent],
  providers: [{ provide: APP, useValue: APP_VALUE }],
  template: `
    <fs-scheduler [store]="o.store" [fields]="o.fields" [writer]="o.writer" [title]="o.title" [create]="o.create" [now]="o.now" [hiddenWeekdays]="o.hiddenWeekdays" [period]="o.period" [resourcePeriod]="o.resourcePeriod" [unitsPeriod]="o.unitsPeriod" [groups]="groups()" [member]="o.member" [gridView]="o.gridView" [monthList]="o.monthList" [monthScroll]="o.monthScroll" [links]="o.links" [canLink]="o.canLink" (linkSelectionChange)="onLinks($event)" [views]="views()" [hours]="hours()" [locale]="o.locale" [hourCycle]="o.hourCycle" [calendarSystem]="o.calendarSystem"
                  [label]="o.label" [messages]="messages()" [timeEditorMessages]="timeEditorMessages()" [editor]="editor" [editorFactory]="editorFactory" [resources]="resources()"
                  [view]="view()" [date]="date()" [calendar]="calendar()" [toolbar]="toolbar()" [selection]="selection()" [collapsed]="collapsed()" (collapsedChange)="onCollapsed($event)" [filter]="filter()" (selectionChange)="onSelectionChange($event)" (open)="onOpen($event)" [dropIn]="o.dropIn" [narrow]="o.narrow" [monthWeeks]="o.monthWeeks" [turnAtEdge]="o.turnAtEdge" (menu)="onMenu($event)" (viewChange)="onView($event)" (dateChange)="onDate($event)">
      @if (content) {
        <ng-template fsSchedulerEvent let-record><fs-event-content [record]="record" /></ng-template>
      }
      @if (rich) {
        <ng-template fsSchedulerResource let-resource><span data-parent="parent">{{ resourceText(resource) }}</span></ng-template>
      }
      @if (o.tooltip) {
        <!-- \`?tooltip\` draws the box through the wrapper's own template, not the core option, so mountTemplate is what runs. -->
        <ng-template fsSchedulerTooltip let-record let-occurrence="occurrence" let-surface="surface" let-anchor="anchor">{{ tip(record, occurrence, surface, anchor) }}</ng-template>
      }
      <span class="projected">not drawn</span>
    </fs-scheduler>
    @if (other; as p) {
      <fs-scheduler [store]="p.store" [fields]="p.fields" [writer]="p.writer" [title]="p.title" [view]="p.view" [date]="p.date" [now]="p.now" [locale]="p.locale" [label]="p.label" [member]="p.member" />
    }
  `,
})
class App {
  readonly o = options;
  readonly other = otherOptions;
  readonly content = appContent;
  readonly rich = richHeader;
  readonly resourceText = resourceText;
  readonly editor = customEditor && !factoryEditor ? TitleEditor : undefined;
  readonly editorFactory = factoryEditor ? domEditor : undefined;
  readonly view = signal<SchedulerView>(options.view);
  readonly date = signal<WallTime>(options.date);
  readonly resources = signal(options.resources);
  readonly timeEditorMessages = signal(options.timeEditorMessages);
  readonly messages = signal(options.messages);
  readonly groups = signal(options.groups);
  readonly calendar = signal(options.calendar);
  readonly toolbar = signal(options.toolbar);
  readonly selection = signal(options.selection);
  readonly collapsed = signal(options.collapsed);
  readonly onCollapsed = options.onCollapsedChange!;
  readonly filter = signal(options.filter);
  /** Reading it in `views` and `hours` is what makes `bump` run the template again with a new array and a new object and nothing else changed. */
  readonly tick = signal(0);
  readonly onSelectionChange = onSelectionChange;
  readonly onLinks = options.onLinkSelectionChange ?? ((): void => {});
  readonly onOpen = onOpen;
  readonly onMenu = menuHandler;
  @ViewChild(Scheduler) scheduler?: Scheduler<Row>;
  tip(record: Row, occurrence: SchedulerTooltipContext<Row>['occurrence'], surface: SchedulerTooltipContext<Row>['surface'], anchor: HTMLElement): string {
    return tooltipText({ record, occurrence, surface, anchor });
  }
  onView(v: SchedulerView): void {
    options.onViewChange?.(v);
    this.view.set(v);
  }
  onDate(d: WallTime): void {
    options.onDateChange?.(d);
    this.date.set(d);
  }

  /** `?inline`: the same views in a new array on every change detection. */
  views(): typeof options.views {
    return inlinePage ? (this.tick(), inlineViews()) : options.views;
  }

  /** `?inline`: the same hours in a new object on every change detection. */
  hours(): typeof options.hours {
    return inlinePage ? (this.tick(), inlineHours()) : options.hours;
  }
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('root') as HTMLElement).instance;
  // Bootstrap renders synchronously, event content included.
  performance.mark('fs:first-render');
  /** Applies a change now, as the React page's flushSync does. */
  const now = (change: () => void): void => {
    change();
    appRef.tick();
  };
  const demo: SchedulerDemo = {
    show: (v, d) =>
      now(() => {
        app.view.set(v);
        app.date.set(d);
      }),
    calendar: (same) => now(() => app.calendar.set(same ? lunchAgain() : LUNCH)),
    filter: (text) => now(() => app.filter.set(titleHas(text))),
    selection: (ids) => now(() => app.selection.set(ids)),
    collapsed: (rows) => now(() => app.collapsed.set(rows)),
    shout: () => now(() => app.resources.set(shoutedResources)),
    timeEditorMessages: (m) => now(() => app.timeEditorMessages.set(m)),
    messages: (m) => now(() => app.messages.set(m)),
    regroup: (unhide) => now(() => app.groups.set(unhide ? unhidden : regrouped)),
    toolbar: (on) => now(() => app.toolbar.set(on)),
    bump: () => now(() => app.tick.update((t) => t + 1)),
    unmount: () => appRef.destroy(),
  };
  const engine = (): SchedulerEngine | null | undefined => app.scheduler?.engine;
  Object.defineProperty(window, 'scheduler', { get: engine, configurable: true });
  Object.assign(window, { store, txLog, navLog, contentLog, editorLog, selections, opens, demo });
});
