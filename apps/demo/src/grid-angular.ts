/**
 * Grid demo, Angular: the grid page's scenario with Region cells from an `fsGridCell` template and an
 * Angular editor on Name, both injecting a value provided above the grid. `?editor=late` draws the
 * editor's control one change detection pass after the editor opens, and `?editor=prepend` draws a
 * button in front of it then.
 */
import { Component, EventEmitter, InjectionToken, Input, Output, ViewChild, computed, inject, signal, type OnDestroy, type OnInit } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Grid, GridCell } from '@flowact/angular';
import { createStore, type Scalar } from '@flowact/data';
import type { ColumnDef, ColumnState, Grid as GridEngine, GridMessages, GridOptions, GridSelection } from '@flowact/grid';
import { searchBox } from './grid-search-box.ts';
import { bandLevels, columns, componentLog as log, gridEvents, highRowClass, logEvent, logMenu, logOpen, makeItems, nameQuery, ownsNewline, requireName, searchOf, withBands, type Item, type WrapperGridDemo } from './grid-scenario.ts';
import { customMessages, GRID } from './messages.ts';

const PARENT = new InjectionToken<string>('parent-value');

@Component({
  selector: 'fs-region-cell',
  template: '<span [attr.data-parent]="parent">{{ value }}</span>',
})
class RegionCell implements OnInit, OnDestroy {
  @Input() value: Scalar = null;
  readonly parent = inject(PARENT);
  ngOnInit(): void {
    log.mounted++;
  }
  ngOnDestroy(): void {
    log.unmounted++;
  }
}

const mode = new URLSearchParams(location.search).get('editor');
const late = mode === 'late';

/** A multiline editor: Shift+Enter is a newline, Enter commits. */
@Component({
  selector: 'fs-name-editor',
  template: '@if (front()) {<button type="button">Clear</button>} @if (shown()) {<textarea rows="1" data-editor="angular" [attr.data-parent]="parent" [value]="start" (input)="input($event)" (focus)="toEnd($event)"></textarea>}',
})
class NameEditor implements OnInit, OnDestroy {
  @Input() value: Scalar = null;
  @Output() readonly change = new EventEmitter<Scalar>();
  readonly parent = inject(PARENT);
  readonly shown = signal(!late);
  readonly front = signal(false);
  start = '';
  ngOnInit(): void {
    this.start = this.value === null ? '' : String(this.value);
    log.editors++;
    if (late) queueMicrotask(() => this.shown.set(true));
    if (mode === 'prepend') queueMicrotask(() => this.front.set(true));
  }
  ngOnDestroy(): void {
    log.editors--;
  }
  input(e: Event): void {
    this.change.emit((e.target as HTMLTextAreaElement).value);
  }
  toEnd(e: FocusEvent): void {
    const el = e.target as HTMLTextAreaElement;
    el.setSelectionRange(el.value.length, el.value.length);
  }
}

const wrapperColumns: readonly ColumnDef<Item>[] = withBands(columns, bandLevels(new URLSearchParams(location.search))).map((c) => (c.id === 'name' ? { ...c, editor: 'name', validate: requireName } : c));

performance.mark('fs:render-start');
const params = new URLSearchParams(location.search);
const store = createStore<Item>({ getId: (r) => r.id, records: makeItems(Number(params.get('rows') ?? 10_000)) });
const selectAll = params.get('select') === 'all' || undefined;

@Component({
  selector: 'fs-grid-demo',
  imports: [Grid, GridCell, RegionCell],
  providers: [{ provide: PARENT, useValue: 'parent' }],
  template: `
    <fs-grid [source]="store" [columns]="cols()" [query]="query()" label="Items" treeColumn="name" [headerFilters]="true" [editors]="editors" [messages]="messages()" [rowClass]="rowClass()" [rowHeights]="rowHeights()" [search]="search()" [columnState]="state()" [selection]="selection()" [rowSelection]="selectAll" [checkboxSelection]="selectAll" [cellSelection]="selectAll"
      (focusChange)="on.focus($event)" (columnStateChange)="on.columnState($event)" (selectionChange)="on.selection($event)" (open)="on.open($event)" (menu)="on.menu($event)" (pasted)="on.paste($event)" (rowsChange)="on.rows($event)" (queryChange)="on.query($event)">
      <ng-template fsGridCell="region" let-value><fs-region-cell [value]="value" /></ng-template>
    </fs-grid>
  `,
})
class App {
  readonly store = store;
  readonly count = signal(wrapperColumns.length);
  readonly text = signal<string | null>(null);
  readonly state = signal<ColumnState | undefined>(undefined);
  readonly selection = signal<GridSelection | undefined>(undefined);
  readonly selectAll = selectAll;
  readonly cols = computed(() => wrapperColumns.slice(0, this.count()));
  readonly query = computed(() => nameQuery(this.text()));
  readonly found = signal<string | null>(null);
  readonly search = computed(() => searchOf(this.found()) ?? undefined);
  readonly editors = { name: { component: NameEditor, ownsKey: ownsNewline } };
  readonly messages = signal<Partial<GridMessages> | undefined>(customMessages ? GRID : undefined);
  readonly rowClass = signal<GridOptions<Item>['rowClass']>(undefined);
  readonly rowHeights = signal<GridOptions<Item>['rowHeights']>(undefined);
  readonly on = { focus: logEvent('focus'), columnState: logEvent('columnState'), selection: logEvent('selection'), open: logOpen, menu: logMenu, paste: logEvent('paste'), rows: logEvent('rows'), query: logEvent('query') };
  @ViewChild(Grid) grid?: Grid<Item>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('root') as HTMLElement).instance;
  // Bootstrap renders synchronously, cells included.
  performance.mark('fs:first-render');
  /** Applies a change now, as the React page's flushSync does. */
  const now = (change: () => void): void => {
    change();
    appRef.tick();
  };
  const demo: WrapperGridDemo = {
    columns: (n) => now(() => app.count.set(n)),
    rowClass: () => now(() => app.rowClass.set(highRowClass)),
    rowHeights: (h) => now(() => app.rowHeights.set(h)),
    filter: (t) => now(() => app.text.set(t)),
    search: (t) => now(() => app.found.set(t)),
    columnState: (s) => now(() => app.state.set(s)),
    selection: (s) => now(() => app.selection.set(s)),
    messages: (m) => now(() => app.messages.set(m)),
    unmount: () => appRef.destroy(),
  };
  const engine = (): GridEngine<Item> | null | undefined => app.grid?.engine;
  Object.defineProperty(window, 'grid', { get: engine, configurable: true });
  Object.assign(window, { store, log, demo, gridEvents });
  searchBox(demo.search, engine);
});
