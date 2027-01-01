/**
 * Kanban demo, Angular: the board of `kanban-scenario.ts` with cards from an `fsKanbanCard` template whose component
 * injects a value provided above the board, and the default card editor. `?editor=custom` replaces the editor with an
 * Angular one-textarea editor of the title that injects the same value; `?editor=late` is that editor drawing its
 * control one change detection pass after the dialog opens. A span inside `fs-kanban` is content the component does not
 * draw.
 */
import { Component, EventEmitter, InjectionToken, Input, Output, ViewChild, computed, inject, signal, type OnDestroy, type OnInit } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Kanban, KanbanCard } from '@flowact/angular';
import type { Kanban as KanbanEngine, KanbanCollapsed, KanbanColumn, KanbanLane, KanbanMessages } from '@flowact/kanban';
import { boardOptions, callbacks, cardFields, customEditor, editorLog, events, log, meta, opens, readOnly, selections, signals, titleFilter, type KanbanDemo, type KanbanTime, type Task, type TaskSort } from './kanban-scenario.ts';
import { menuHandler } from './menu-demo.ts';

const PARENT = new InjectionToken<string>('parent-value');

@Component({
  selector: 'fs-card',
  template: '<div [attr.data-parent]="parent">{{ task.title }}</div><div class="meta" dir="auto">{{ meta(task) }}</div>',
})
class Card implements OnInit, OnDestroy {
  @Input({ required: true }) task!: Task;
  readonly parent = inject(PARENT);
  readonly meta = meta;
  ngOnInit(): void {
    log.created++;
  }
  ngOnDestroy(): void {
    log.destroyed++;
  }
}

const late = new URLSearchParams(location.search).get('editor') === 'late';

@Component({
  selector: 'fs-title-editor',
  template: '@if (shown()) {<textarea name="title" aria-label="Title" data-editor="angular" [attr.data-parent]="parent" [value]="start" (input)="input($event)"></textarea>}',
})
class TitleEditor implements OnInit, OnDestroy {
  @Input({ required: true }) record!: Task;
  @Output() readonly change = new EventEmitter<Partial<Task>>();
  readonly parent = inject(PARENT);
  readonly shown = signal(!late);
  start = '';
  ngOnInit(): void {
    this.start = this.record.title;
    if (late) queueMicrotask(() => this.shown.set(true));
  }
  ngOnDestroy(): void {
    editorLog.destroyed++;
  }
  input(e: Event): void {
    this.change.emit({ title: (e.target as HTMLTextAreaElement).value.trim() });
  }
}

const options = boardOptions();
performance.mark('fs:render-start');

@Component({
  selector: 'fs-kanban-demo',
  imports: [Kanban, KanbanCard, Card],
  providers: [{ provide: PARENT, useValue: 'parent' }],
  template: `
    <fs-kanban [store]="o.store" [column]="o.column" [columns]="columns()" [lane]="o.lane" [lanes]="lanes()" [rank]="o.rank" [cardHeight]="cardHeight()"
               [label]="o.label" [columnEdit]="o.columnEdit" [canChangeColumn]="o.canChangeColumn" [messages]="messages()" [zone]="time().zone" [calendar]="time().calendar" [timeEditorMessages]="time().timeEditorMessages" [fields]="fields" [editor]="editor" [collapsed]="collapsed()" [selection]="selection()" [filter]="filter()" [relations]="o.relations" [sort]="sort()"
               [cardDate]="o.cardDate" [cardEnd]="o.cardEnd" [overdue]="o.overdue" [now]="o.now" [locale]="o.locale" [hourCycle]="o.hourCycle" [calendarSystem]="o.calendarSystem"
               (selectionChange)="report($event)" (focusChange)="on.onFocusChange!($event)" (dragStart)="on.onDragStart!($event)"
               (dragCancel)="on.onDragCancel!($event)" (move)="on.onMove!($event)" (moveRefused)="on.onMoveRefused!($event)" (collapsedChange)="on.onCollapsedChange!($event)" (columnChange)="on.onColumnChange!($event)"
               (open)="opened($event)" (menu)="onMenu($event)">
      <ng-template fsKanbanCard let-record><fs-card [task]="record" /></ng-template>
      <span class="projected">not drawn</span>
    </fs-kanban>
  `,
})
class App {
  readonly o = options;
  readonly on = callbacks;
  readonly report = signals.onSelectionChange;
  readonly opened = signals.onOpen ?? ((): void => {});
  readonly onMenu = menuHandler;
  readonly fields = readOnly ? undefined : cardFields(options);
  readonly editor = customEditor || late ? TitleEditor : undefined;
  readonly columns = signal<readonly KanbanColumn[]>(options.columns);
  readonly text = signal<string | null>(null);
  readonly time = signal<KanbanTime>(options);
  readonly lanes = signal<readonly KanbanLane[]>(options.lanes ?? []);
  readonly cardHeight = signal(options.cardHeight);
  readonly messages = signal<Partial<KanbanMessages> | undefined>(options.messages);
  readonly sort = signal<TaskSort>(options.sort);
  readonly selection = signal(signals.selection);
  readonly collapsed = signal<KanbanCollapsed | undefined>(undefined);
  readonly filter = computed(() => {
    const t = this.text();
    return t === null ? undefined : titleFilter(t);
  });
  @ViewChild(Kanban) board?: Kanban<Task>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('app') as HTMLElement).instance;
  // Bootstrap renders synchronously, cards included.
  performance.mark('fs:first-render');
  /** Applies a change now, as the React page's flushSync does. */
  const now = (change: () => void): void => {
    change();
    appRef.tick();
  };
  const demo: KanbanDemo = {
    filter: (t) => now(() => app.text.set(t)),
    columns: (c) => now(() => app.columns.set(c)),
    lanes: (l) => now(() => app.lanes.set(l)),
    cardHeight: (px) => now(() => app.cardHeight.set(px)),
    messages: (m) => now(() => app.messages.set(m)),
    sort: (k) => now(() => app.sort.set(k ?? undefined)),
    selection: (ids) => now(() => app.selection.set(ids)),
    collapsed: (next) => now(() => app.collapsed.set(next)),
    time: (t) => now(() => app.time.update((was) => ({ ...was, ...t }))),
    unmount: () => appRef.destroy(),
  };
  const engine = (): KanbanEngine<Task> | null | undefined => app.board?.engine;
  Object.defineProperty(window, 'kanban', { get: engine, configurable: true });
  Object.assign(window, { store: options.store, log, editorLog, demo, events, selections, opens, columns: options.columns, lanes: options.lanes });
});
