/**
 * Angular wrapper over the framework-free grid. Input changes go through the grid's setters, so the
 * grid, its scroll position, and its focus survive them. An `<ng-template fsGridCell="<column id>">`
 * child renders that column's cells, an `<ng-template fsGridDetail>` child draws the detail area of a record, and components in `editors` render cell editors. Both are views
 * attached to the application, so injection from above the grid reaches them. Grid events are
 * outputs; the grid instance is `engine`.
 */
import type { Connection, DerivedRows, FilterNode, Id, QuerySupport, RowQuery, Scalar } from '@flowact/data';
import type { MenuInfo, OpenInfo } from '@flowact/dom';
import { activeIn } from '@flowact/dom/internal';
import { gridFirstView } from '@flowact/first-view';
import {
  createGrid,
  createColumnPanel,
  createFilterPanel,
  createPivotPanel,
  type CellContext,
  type CellEditor,
  type ColumnDef,
  type ColumnState,
  type EditorContext,
  type EditorFactory,
  type Grid as GridEngine,
  type GridFocus,
  type GridMessages,
  type GridOptions,
  type GridSearch,
  type GridPivot,
  type GridPageInfo,
  type SelectionSummary,
  type GridQuerySelection,
  type GridSelection,
  type GridSource,
  type PasteResult,
  type ColumnPanel as ColumnPanelEngine,
  type ColumnPanelMessages,
  type ColumnPanelOptions,
  type FilterPanel as FilterPanelEngine,
  type FilterPanelMessages,
  type FilterPanelOptions,
  type PivotPanel as PivotPanelEngine,
  type PivotPanelMessages,
  type PivotPanelOptions,
  type RowDetailContext,
  type FirstViewOptions,
} from '@flowact/grid';
import {
  ApplicationRef,
  Component,
  ContentChild,
  ContentChildren,
  Directive,
  ElementRef,
  EventEmitter,
  Injector,
  Input,
  Output,
  QueryList,
  TemplateRef,
  PLATFORM_ID,
  inject,
  type AfterViewInit,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
  type Type,
} from '@angular/core';
import { useInLanguage } from './in-language.ts';
import { COLUMN_PANEL, defined, FILTER_PANEL, GRID, keysOf, PIVOT_PANEL } from './options.ts';
import { createChanged, FOCUSABLE, GridCell, liveChanged, mountComponent, mountTemplate, templateColumns, watchControl } from './templates.ts';
import { writeFirstView } from './first-view.ts';

export { GridCell, type GridCellContext } from './templates.ts';

/** What an `fsGridDetail` template gets: the record as the implicit `let-record`, and the detail context by name. */
export interface GridDetailContext<R> extends RowDetailContext<R> {
  readonly $implicit: R;
}

/** `<ng-template fsGridDetail let-record>`: draws the detail area of a record. See `GridOptions.rowDetail`. Read when the grid is created. */
@Directive({ selector: 'ng-template[fsGridDetail]' })
export class GridDetail<R = unknown> {
  readonly template: TemplateRef<GridDetailContext<R>> = inject(TemplateRef);
}

export interface GridEditor {
  /**
   * Gets the inputs it declares of `value` (the starting draft), `typed`, `column`, and `record`,
   * and emits every new draft from its `change` output.
   */
  readonly component: Type<unknown>;
  /** Keys the editor keeps for itself, such as Shift+Enter in a multiline editor. Other keys commit (Enter, Tab) or cancel (Escape). */
  readonly ownsKey?: (e: KeyboardEvent) => boolean;
  /** True for an element outside the editor that is part of it, such as a list drawn under the body: focus there does not end the edit. An element named by the editor's `aria-controls` or `aria-owns` needs no answer. */
  readonly ownsFocus?: (el: Element) => boolean;
}

/**
 * An Angular editor renders synchronously into its own host element. The ARIA the grid pushes goes on the control that
 * was focused last inside it, also after focus leaves it, else on the first focusable element, and the focus the grid
 * gives goes where the ARIA is. A control drawn later, such as one under `@if`, gets the ARIA when no control in the
 * editor has had focus, and the focus when the grid asked for it before the editor had a control.
 */
function angularEditor<R>(appRef: ApplicationRef, injector: Injector, editor: () => GridEditor | undefined): EditorFactory<R> {
  return (ctx: EditorContext<R>): CellEditor => {
    const spec = editor();
    if (!spec) throw new Error(`No Angular editor for column ${ctx.column.id}`);
    let draft: Scalar = ctx.typed ?? ctx.value;
    const ref = mountComponent<Scalar>(appRef, injector, spec.component, { value: draft, typed: ctx.typed, column: ctx.column, record: ctx.record }, (v) => {
      draft = v;
      ctx.changed();
    });
    const el = ref.location.nativeElement as HTMLElement;
    const control = (): HTMLElement | null => el.querySelector<HTMLElement>(FOCUSABLE);
    let aria: Readonly<Record<string, string>> = {};
    let carrier: HTMLElement | null = null;
    let last: HTMLElement | null = null;
    el.addEventListener('focusin', (e) => {
      if (e.target instanceof HTMLElement && e.target !== el) last = e.target;
    });
    /** The last control focused inside the editor while it is still there, else the first focusable one. */
    const target = (): HTMLElement | null => (last && el.contains(last) ? last : control());
    /** Puts `next` on `c` and takes the ARIA off the element that had it, so one element carries it. */
    const place = (c: HTMLElement | null, next: Readonly<Record<string, string>>): void => {
      for (const name of Object.keys(aria)) carrier?.removeAttribute(name);
      for (const [name, value] of Object.entries(next)) c?.setAttribute(name, value);
      carrier = c;
      aria = next;
    };
    let focusLater = false;
    const stop = watchControl(el, FOCUSABLE, (c) => {
      if (focusLater) c.focus({ preventScroll: true });
      focusLater = false;
      place(target(), aria);
    });
    return {
      el,
      read: () => draft,
      ...(spec.ownsKey && { ownsKey: spec.ownsKey }),
      ...(spec.ownsFocus && { ownsFocus: spec.ownsFocus }),
      focus() {
        const c = carrier && el.contains(carrier) ? carrier : control();
        c?.focus({ preventScroll: true });
        focusLater = c === null;
      },
      aria: (next) => place(target(), next),
      destroy() {
        stop();
        ref.destroy();
      },
    };
  };
}

const CREATE = keysOf(GRID, 'recreate');
const OPTIONS = keysOf(GRID, 'recreate', 'setter').filter((k) => k !== 'columns');

@Component({
  selector: 'fs-grid',
  template: '',
  host: { '[style.display]': "'block'", '[style.height]': "'100%'" },
})
export class Grid<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `true`, or `{ rows, nonce }`: at most `rows` of them, default 50, and the CSP nonce of the table's `<style>`. Default none.
   */
  @Input() firstView?: boolean | FirstViewOptions | undefined;
  @Input({ required: true }) source!: GridSource<R>;
  /** Range mode when its provider has `loadRows`. See `GridOptions.connection`. */
  @Input() connection?: Connection<R> | undefined;
  /** The server's sort and filter support in range mode. See `GridOptions.support`. */
  @Input() support?: QuerySupport | undefined;
  /** Shows the records as a pivot. See `GridOptions.pivot`. A change recreates the grid. */
  @Input() pivot?: GridOptions<R>['pivot'];
  /** Lets the user set the widths of a pivot's columns. See `GridOptions.pivotResize`. A change recreates the grid. */
  @Input() pivotResize?: GridOptions<R>['pivotResize'];
  /** `gridPivot` from `@flowact/grid`, which `pivot` needs. See `GridOptions.pivotEngine`. A change recreates the grid. */
  @Input() pivotEngine?: GridOptions<R>['pivotEngine'];
  /** The provider's `loadComputed`, for a pivot the server computes. See `GridOptions.loadComputed`. A change recreates the grid. */
  @Input() loadComputed?: GridOptions<R>['loadComputed'];
  /** A view saved from `getView`. See `GridOptions.view`. A change recreates the grid. */
  @Input() view?: GridOptions<R>['view'];
  @Input({ required: true }) columns!: readonly ColumnDef<R>[];
  @Input() query?: RowQuery<R> | undefined;
  @Input() rowHeight?: number | undefined;
  /** Lets column titles break over several lines. See `GridOptions.headerWrap`. A change recreates the grid. */
  @Input() headerWrap?: boolean | undefined;
  @Input() label?: string | undefined;
  @Input() treeColumn?: string | undefined;
  @Input() headerFilters?: boolean | undefined;
  /** Classes of a row element. See `GridOptions.rowClass`. Keep the same function between renders. */
  @Input() rowClass?: GridOptions<R>['rowClass'];
  /** How tall record rows are. See `GridOptions.rowHeights`. Keep the same function between renders. */
  @Input() rowHeights?: GridOptions<R>['rowHeights'];
  /** Finds rows by the text they show. See `GridOptions.search`. A value equal in content changes nothing. */
  @Input() search?: GridSearch | undefined;
  @Input() columnState?: ColumnState | undefined;
  @Input() rowSelection?: boolean | undefined;
  @Input() checkboxSelection?: boolean | undefined;
  @Input() cellSelection?: boolean | undefined;
  /** The headers in a copy, and cutting cells. See `GridOptions.clipboard`. A change recreates the grid. */
  @Input() clipboard?: GridOptions<R>['clipboard'];
  /** Shows the count, sum, average, minimum and maximum of the selected cells under the rows. See `GridOptions.selectionSummary`. A change recreates the grid. */
  @Input() selectionSummary?: GridOptions<R>['selectionSummary'];
  @Input() selectAll?: GridOptions<R>['selectAll'];
  @Input() selection?: GridOptions<R>['selection'] | undefined;
  /** The page of rows shown. See `GridOptions.page`. */
  @Input() page?: GridOptions<R>['page'];
  /** The records whose detail is open. See `GridOptions.openDetails`. */
  @Input() openDetails?: GridOptions<R>['openDetails'];
  /** Keeps the headers of the groups scrolled through at the top of the rows. See `GridOptions.stickyGroups`. A change recreates the grid. */
  @Input() stickyGroups?: GridOptions<R>['stickyGroups'];
  /** Edits every cell of a row at once. See `GridOptions.rowEditing`. A change recreates the grid. */
  @Input() rowEditing?: GridOptions<R>['rowEditing'];
  /** Adds a column that numbers the rows as shown. See `GridOptions.rowNumbers`. A change recreates the grid. */
  @Input() rowNumbers?: GridOptions<R>['rowNumbers'];
  /** Marks a cell for a moment when its value changes from outside. See `GridOptions.flashChanges`. A change recreates the grid. */
  @Input() flashChanges?: GridOptions<R>['flashChanges'];
  /** Notes on single cells: pass `gridNotes`, made once. See `GridOptions.notes`. A change recreates the grid. */
  @Input() notes?: GridOptions<R>['notes'];
  /** Columns the user makes out of the others: pass `gridCalculated()`, made once. See `GridOptions.calculatedColumns`. A change recreates the grid. */
  @Input() calculatedColumns?: GridOptions<R>['calculatedColumns'];
  /** Looks cells get by rules in the column state: pass `gridFormatRules()`, made once. See `GridOptions.formatRules`. A change recreates the grid. */
  @Input() formatRules?: GridOptions<R>['formatRules'];
  /** Header bands the user collapses and moves: pass `gridBands()`. See `GridOptions.bands`. A change recreates the grid. */
  @Input() bands?: GridOptions<R>['bands'];
  /** Shows each group's aggregates under their columns. See `GridOptions.groupTotals`. A change recreates the grid. */
  @Input() groupTotals?: GridOptions<R>['groupTotals'];
  /** Makes the grid as tall as its rows, scrolled by the page. See `GridOptions.autoHeight`. A change recreates the grid. */
  @Input() autoHeight?: GridOptions<R>['autoHeight'];
  /** Records that stay above or below the rows while those scroll, and where the summary row stands. See `GridOptions.pinnedRows`. */
  @Input() pinnedRows?: GridOptions<R>['pinnedRows'];
  /** Lets the user move rows; the order is kept in a field. See `GridOptions.rowOrder`. A change recreates the grid. */
  @Input() rowOrder?: GridOptions<R>['rowOrder'];
  /** The zone `time` columns show, filter, and write times in. See `GridOptions.zone`. A change recreates the grid. */
  @Input() zone?: string | undefined;
  @Input() calendar?: GridOptions<R>['calendar'];
  /** The date, time, and number cells' locale. See `GridOptions.locale`. A change recreates the grid. */
  @Input() locale?: string | undefined;
  @Input() hourCycle?: GridOptions<R>['hourCycle'];
  @Input() calendarSystem?: string | undefined;
  @Input() timeEditorMessages?: GridOptions<R>['timeEditorMessages'];
  /** The cell editors' date grid and its first weekday. See `GridOptions.dateGrid`. A change recreates the grid. */
  @Input() dateGrid?: GridOptions<R>['dateGrid'];
  /** The date and time inputs as the suite's own sections. See `GridOptions.segmentedInput`. A change recreates the grid. */
  @Input() segmentedInput?: GridOptions<R>['segmentedInput'];
  @Input() weekStart?: number | undefined;
  /** Replaces some or all of the grid's `DEFAULT_MESSAGES`. A change recreates the grid. */
  @Input() messages?: Partial<GridMessages> | undefined;
  @Input() icons?: GridOptions<R>['icons'];
  /** Angular editors by the name a column gives in `editor`. Names are read when the grid is created. */
  @Input() editors?: Readonly<Record<string, GridEditor>> | undefined;

  @Output() readonly focusChange = new EventEmitter<GridFocus>();
  @Output() readonly columnStateChange = new EventEmitter<ColumnState>();
  @Output() readonly selectionChange = new EventEmitter<GridSelection | GridQuerySelection>();
  /** `onOpen`: the user asks to open a record. */
  @Output() readonly open = new EventEmitter<OpenInfo<R>>();
  /** `onMenu`, passed when the output has a listener at creation: the user asks for a menu on a record. */
  @Output() readonly menu: EventEmitter<MenuInfo<R>> = new EventEmitter();
  /** `onPaste`. Not `paste`: a `(paste)` binding on the host also gets the DOM paste event that bubbles out of the grid. */
  @Output() readonly pasted = new EventEmitter<PasteResult>();
  /** The user opened or shut a detail: every record whose detail is open now. */
  @Output() readonly openDetailsChange = new EventEmitter<readonly Id[]>();
  /** What the numbers in the selected cells add up to changed. Null without a selected cell. */
  @Output() readonly selectionSummaryChange = new EventEmitter<SelectionSummary | null>();
  /** The page shown or the number of pages changed. */
  @Output() readonly pageChange = new EventEmitter<GridPageInfo>();
  @Output() readonly rowsChange = new EventEmitter<DerivedRows>();
  @Output() readonly queryChange = new EventEmitter<RowQuery<R>>();

  @ContentChildren(GridCell) cells?: QueryList<GridCell<R>>;
  @ContentChild(GridDetail) detail?: GridDetail<R>;

  /** The grid instance, from view init until destroy. */
  engine: GridEngine<R> | null = null;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly browser = inject(PLATFORM_ID) === 'browser';
  private readonly filled = useInLanguage('grid', this, () => {
    if (!this.engine) return;
    this.ngOnDestroy();
    this.create();
  });
  private readonly appRef = inject(ApplicationRef);
  private readonly injector = inject(Injector);

  ngAfterViewInit(): void {
    if (this.browser) this.create();
    else if (this.firstView) writeFirstView(this.host, gridFirstView({ ...defined(this.filled, OPTIONS), columns: this.columns, rowDetail: this.detail }, this.firstView));
  }

  ngOnChanges(changes: SimpleChanges): void {
    const grid = this.engine;
    if (!grid) return;
    if (CREATE.some((k) => createChanged(changes[k]))) {
      this.ngOnDestroy();
      this.create();
      return;
    }
    if (changes['columns']) grid.setColumns(this.columnsOf());
    if (changes['rowClass']) grid.setRowClass(this.rowClass);
    if (changes['rowHeights']) grid.setRowHeights(this.rowHeights);
    if (changes['search']) grid.setSearch(this.search ?? null);
    if (changes['query']) grid.setQuery(this.query ?? {});
    if (changes['columnState'] && this.columnState) grid.setColumnState(this.columnState);
    if (changes['selection'] && this.selection) grid.setSelection(this.selection);
    if (changes['page']) grid.setPage(this.page ?? null);
    if (changes['openDetails']) grid.setOpenDetails(this.openDetails ?? []);
    if (changes['pinnedRows']) grid.setPinnedRows(this.pinnedRows ?? {});
  }

  ngOnDestroy(): void {
    this.engine?.destroy();
    this.engine = null;
  }

  private create(): void {
    const detail = this.detail?.template;
    this.engine = createGrid(this.host, {
      ...defined(this.filled, OPTIONS),
      // The grid always gets a handler, so without one of the app's it is told that no rows are to be selected.
      ...(!this.selectionChange.observed && !this.selection && { rowSelection: this.rowSelection ?? false }),
      columns: this.columnsOf(),
      ...(detail && {
        rowDetail: (el: HTMLElement, at: RowDetailContext<R>) => {
          const view = mountTemplate(this.appRef, detail, el, { ...at, $implicit: at.record });
          return { update: (next: RowDetailContext<R>) => view.update({ ...next, $implicit: next.record }), unmount: view.destroy };
        },
      }),
      editors: Object.fromEntries(Object.keys(this.editors ?? {}).map((name) => [name, angularEditor<R>(this.appRef, this.injector, () => this.editors?.[name])])),
      onFocusChange: (f) => this.focusChange.emit(f),
      onColumnStateChange: (s) => this.columnStateChange.emit(s),
      onSelectionChange: (s) => this.selectionChange.emit(s),
      onOpen: (o) => this.open.emit(o),
      ...(this.menu.observed && { onMenu: (m) => this.menu.emit(m) }),
      onPaste: (r) => this.pasted.emit(r),
      onSelectionSummaryChange: (v) => this.selectionSummaryChange.emit(v),
      onPageChange: (v) => this.pageChange.emit(v),
      onOpenDetailsChange: (v) => this.openDetailsChange.emit(v),
      onRowsChange: (r) => this.rowsChange.emit(r),
      onQueryChange: (q) => this.queryChange.emit(q),
    });
  }

  /** Columns with an `fsGridCell` template are read when the columns are: a template added later shows on the next `columns`. */
  private columnsOf(): ColumnDef<R>[] {
    return templateColumns(this.appRef, this.columns, this.cells);
  }
}

const PANEL_CREATE = keysOf(PIVOT_PANEL, 'recreate');
const PANEL_OPTIONS = keysOf(PIVOT_PANEL, 'recreate', 'setter');

/**
 * The grid's pivot settings panel (`createPivotPanel`). `columns`, `pivot`, and `columnState` go through its setters,
 * so the panel and its focus survive them. `pivotChange` and `columnStateChange` pair with the inputs, so
 * `[(pivot)]` and `[(columnState)]` bind them; bind the grid's `pivot` and `columnState` to the same values.
 */
@Component({
  selector: 'fs-pivot-panel',
  template: '',
  host: { '[style.display]': "'block'" },
})
export class PivotPanel<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) columns!: readonly ColumnDef<R>[];
  @Input({ required: true }) pivot!: GridPivot;
  @Input() columnState?: ColumnState | undefined;
  /** The grid's `locale` and `calendarSystem`. See `PivotPanelOptions.locale`. A change recreates the panel. */
  @Input() locale?: string | undefined;
  @Input() calendarSystem?: string | undefined;
  /** Offers running totals and a column's own `aggregate` function. A change recreates the panel. */
  @Input() moreValues?: boolean | undefined;
  /** `pivotTopSettings`. See `PivotPanelOptions.topMembers`. A change recreates the panel. */
  @Input() topMembers?: PivotPanelOptions<R>['topMembers'];
  /** Values the user writes out of aggregates: pass `gridCalculated()`, made once. See `PivotPanelOptions.calculatedColumns`. */
  @Input() calculatedColumns?: GridOptions<R>['calculatedColumns'];
  /** Replaces some or all of `DEFAULT_PIVOT_PANEL_MESSAGES`. A change recreates the panel. */
  @Input() messages?: Partial<PivotPanelMessages> | undefined;
  @Input() icons?: PivotPanelOptions<R>['icons'];

  @Output() readonly pivotChange = new EventEmitter<GridPivot>();
  @Output() readonly columnStateChange = new EventEmitter<ColumnState>();

  /** The panel instance, from view init until destroy. */
  engine: PivotPanelEngine<R> | null = null;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly browser = inject(PLATFORM_ID) === 'browser';
  private readonly filled = useInLanguage('pivotPanel', this, () => {
    if (!this.engine) return;
    this.ngOnDestroy();
    this.create();
  });

  ngAfterViewInit(): void {
    if (this.browser) this.create();
  }

  ngOnChanges(changes: SimpleChanges): void {
    const panel = this.engine;
    if (!panel) return;
    if (PANEL_CREATE.some((k) => createChanged(changes[k]))) {
      this.ngOnDestroy();
      this.create();
      return;
    }
    if (changes['columns']) panel.setColumns(this.columns);
    if (changes['pivot']) panel.setPivot(this.pivot);
    if (changes['columnState'] && this.columnState) panel.setColumnState(this.columnState);
  }

  ngOnDestroy(): void {
    this.engine?.destroy();
    this.engine = null;
  }

  private create(): void {
    this.engine = createPivotPanel(this.host, {
      ...defined(this.filled, PANEL_OPTIONS),
      onPivotChange: (p) => this.pivotChange.emit(p),
      onColumnStateChange: (s) => this.columnStateChange.emit(s),
    });
  }
}

const FILTER_CREATE = keysOf(FILTER_PANEL, 'recreate');
const FILTER_OPTIONS = keysOf(FILTER_PANEL, 'recreate', 'setter');

/**
 * The grid's filter tree panel (`createFilterPanel`). `columns` and `where` go through its setters, so the panel and
 * its focus survive them. `whereChange` pairs with the input, so `[(where)]` binds it; put what it gives into the
 * grid's column state as `where`, and bind back the state the grid reports, which drops a tree it cannot apply.
 */
@Component({
  selector: 'fs-filter-panel',
  template: '',
  host: { '[style.display]': "'block'" },
})
export class FilterPanel<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) columns!: readonly ColumnDef<R>[];
  @Input() where?: FilterNode | undefined;
  /** The grid's `support` in range mode. See `FilterPanelOptions.support`. A change recreates the panel. */
  @Input() support?: QuerySupport | undefined;
  /** Holds every change until the Apply button is pressed. See `FilterPanelOptions.apply`. A change recreates the panel. */
  @Input() apply?: boolean | undefined;
  /** The grid's `locale`, which says how a number is typed. See `FilterPanelOptions.locale`. A change recreates the panel. */
  @Input() locale?: string | undefined;
  /** Replaces some or all of `DEFAULT_FILTER_PANEL_MESSAGES`. A change recreates the panel. */
  @Input() messages?: Partial<FilterPanelMessages> | undefined;
  @Input() icons?: FilterPanelOptions<R>['icons'];

  @Output() readonly whereChange = new EventEmitter<FilterNode | undefined>();

  /** The panel instance, from view init until destroy. */
  engine: FilterPanelEngine<R> | null = null;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly browser = inject(PLATFORM_ID) === 'browser';
  private readonly filled = useInLanguage('filterPanel', this, () => {
    if (!this.engine) return;
    this.ngOnDestroy();
    this.create();
  });

  ngAfterViewInit(): void {
    if (this.browser) this.create();
  }

  ngOnChanges(changes: SimpleChanges): void {
    const panel = this.engine;
    if (!panel) return;
    if (FILTER_CREATE.some((k) => createChanged(changes[k]))) {
      this.ngOnDestroy();
      this.create();
      return;
    }
    if (changes['columns']) panel.setColumns(this.columns);
    if (changes['where']) panel.setWhere(this.where);
  }

  ngOnDestroy(): void {
    this.engine?.destroy();
    this.engine = null;
  }

  private create(): void {
    this.engine = createFilterPanel(this.host, {
      ...defined(this.filled, FILTER_OPTIONS),
      onWhereChange: (w) => this.whereChange.emit(w),
    });
  }
}

const COLUMN_CREATE = keysOf(COLUMN_PANEL, 'recreate');
const COLUMN_OPTIONS = keysOf(COLUMN_PANEL, 'recreate', 'setter');

/**
 * The grid's column panel (`createColumnPanel`). `columns` and `columnState` go through its setters, so the panel and
 * its focus survive them. `columnStateChange` pairs with the input: bind `[(columnState)]` of the panel and of the grid
 * to one value.
 */
@Component({
  selector: 'fs-column-panel',
  template: '',
  host: { '[style.display]': "'block'" },
})
export class ColumnPanel<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) columns!: readonly ColumnDef<R>[];
  @Input() columnState?: ColumnState | undefined;
  /** What Reset goes back to. See `ColumnPanelOptions.firstState`. A change recreates the panel. */
  @Input() firstState?: ColumnState | undefined;
  /** Replaces some or all of `DEFAULT_COLUMN_PANEL_MESSAGES`. A change recreates the panel. */
  @Input() messages?: Partial<ColumnPanelMessages> | undefined;
  @Input() icons?: ColumnPanelOptions<R>['icons'];

  @Output() readonly columnStateChange = new EventEmitter<ColumnState>();

  /** The panel instance, from view init until destroy. */
  engine: ColumnPanelEngine<R> | null = null;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly browser = inject(PLATFORM_ID) === 'browser';
  private readonly filled = useInLanguage('columnPanel', this, () => {
    if (!this.engine) return;
    this.ngOnDestroy();
    this.create();
  });

  ngAfterViewInit(): void {
    if (this.browser) this.create();
  }

  ngOnChanges(changes: SimpleChanges): void {
    const panel = this.engine;
    if (!panel) return;
    if (COLUMN_CREATE.some((k) => createChanged(changes[k]))) {
      this.ngOnDestroy();
      this.create();
      return;
    }
    if (changes['columns']) panel.setColumns(this.columns);
    if (changes['columnState'] && this.columnState) panel.setColumnState(this.columnState);
  }

  ngOnDestroy(): void {
    this.engine?.destroy();
    this.engine = null;
  }

  private create(): void {
    this.engine = createColumnPanel(this.host, {
      ...defined(this.filled, COLUMN_OPTIONS),
      onColumnStateChange: (s) => this.columnStateChange.emit(s),
    });
  }
}
