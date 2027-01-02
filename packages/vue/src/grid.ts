/**
 * Vue wrapper over the framework-free grid. Prop changes go through the grid's setters, so the grid,
 * its scroll position, and its focus survive them. A scoped slot `cell-<column id>` renders that
 * column's cells, a `rowDetail` slot draws the detail area of a record, and components in `editors` render cell editors, as Teleport children of this
 * component. Grid events are emitted; the grid instance is exposed as `engine`.
 */
import type { Connection, DerivedRows, FilterNode, Id, QuerySupport, RowQuery, Scalar } from '@flowact/data';
import type { MenuInfo, OpenInfo } from '@flowact/dom';
import { gridFirstView } from '@flowact/first-view';
import {
  createColumnPanel,
  createFilterPanel,
  createGrid,
  createPivotPanel,
  type CellContext,
  type CellEditor,
  type ColumnDef,
  type ColumnPanel as ColumnPanelEngine,
  type ColumnPanelMessages,
  type ColumnState,
  type EditorContext,
  type EditorFactory,
  type FilterPanel as FilterPanelEngine,
  type FilterPanelMessages,
  type Grid as GridEngine,
  type GridFocus,
  type GridMessages,
  type GridOptions,
  type GridPivot,
  type GridSearch,
  type GridPageInfo,
  type SelectionSummary,
  type GridQuerySelection,
  type GridSelection,
  type GridSource,
  type PasteResult,
  type PivotPanelOptions,
  type PivotPanel as PivotPanelEngine,
  type PivotPanelMessages,
  type RowDetailFactory,
  type IconMap,
  type FirstViewOptions,
} from '@flowact/grid';
import { defineComponent, getCurrentInstance, h, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Component, type PropType, type Slots } from 'vue';
import { hostNode } from './first-view.ts';
import { useInLanguage } from './language.ts';
import { COLUMN_PANEL, defined, FILTER_PANEL, GRID, keep, keysOf, PIVOT_PANEL } from './options.ts';
import { createTeleports, type AnyRecord, type Teleports } from './teleports.ts';

export const FOCUSABLE = 'input, select, textarea, button, [contenteditable], [tabindex]';

export interface GridEditor {
  /** Gets `value` (the starting draft), `typed`, `column`, and `record`, emits `change` with every new draft, and receives the grid's ARIA as attributes. */
  readonly component: Component;
  /** Keys the editor keeps for itself, such as Shift+Enter in a multiline editor. Other keys commit (Enter, Tab) or cancel (Escape). */
  readonly ownsKey?: (e: KeyboardEvent) => boolean;
  /** True for an element outside the editor that is part of it, such as a list drawn under the body: focus there does not end the edit. An element named by the editor's `aria-controls` or `aria-owns` needs no answer. */
  readonly ownsFocus?: (el: Element) => boolean;
}

/**
 * A Vue editor renders in the next flush after the grid asks for it, into a plain host element. The
 * ARIA the grid pushes falls through to the editor's root, and focus waits for the control to exist.
 */
function vueEditor(teleports: Teleports, editor: () => GridEditor | undefined): EditorFactory<AnyRecord> {
  return (ctx: EditorContext<AnyRecord>): CellEditor => {
    const spec = editor();
    if (!spec) throw new Error(`No Vue editor for column ${ctx.column.id}`);
    const host = ctx.doc.createElement('div');
    let draft: Scalar = ctx.typed ?? ctx.value;
    const props = {
      value: draft,
      typed: ctx.typed,
      column: ctx.column,
      record: ctx.record,
      onChange: (v: Scalar) => {
        draft = v;
        ctx.changed();
      },
    };
    const aria = shallowRef<Readonly<Record<string, string>>>({});
    teleports.set(host, () => h(spec.component, { ...props, ...aria.value }));
    const focus = (): boolean => {
      const el = host.querySelector<HTMLElement>(FOCUSABLE);
      el?.focus({ preventScroll: true });
      return el !== null;
    };
    return {
      el: host,
      read: () => draft,
      ...(spec.ownsKey && { ownsKey: spec.ownsKey }),
      ...(spec.ownsFocus && { ownsFocus: spec.ownsFocus }),
      focus() {
        if (!focus()) void nextTick(focus);
      },
      aria(next) {
        aria.value = next;
      },
      destroy: () => teleports.delete(host),
    };
  };
}

/**
 * Columns with a `cell-<column id>` slot become columns whose `mount` renders the slot through a
 * Teleport. The slot is looked up at render time: a parent render passes new slot functions without
 * new columns.
 */
export function slotColumns(cols: readonly ColumnDef<AnyRecord>[], slots: Slots, teleports: Teleports): ColumnDef<AnyRecord>[] {
  return cols.map((c) => {
    const name = `cell-${c.id}`;
    if (!slots[name]) return c;
    const show = (el: HTMLElement, at: CellContext<AnyRecord>): void => teleports.set(el, () => slots[name]?.({ value: at.value, record: at.record, column: c }));
    return {
      ...c,
      mount(el: HTMLElement, at: CellContext<AnyRecord>) {
        show(el, at);
        return { update: (next: CellContext<AnyRecord>) => show(el, next), unmount: () => teleports.delete(el) };
      },
    };
  });
}

const CREATE = keysOf(GRID, 'recreate');
const OPTIONS = keysOf(GRID, 'recreate', 'setter');

export const Grid = /* @__PURE__ */ defineComponent({
  name: 'FsGrid',
  props: {
    /** The rows in the first HTML of a server render. See `firstView` in the README. */
    firstView: { type: [Boolean, Object] as PropType<boolean | FirstViewOptions> },
    source: { type: Object as PropType<GridSource<AnyRecord>>, required: true },
    /** Range mode when its provider has `loadRows`. See `GridOptions.connection`. */
    connection: { type: Object as PropType<Connection<AnyRecord>> },
    /** The server's sort and filter support in range mode. See `GridOptions.support`. */
    support: { type: Object as PropType<QuerySupport> },
    /** Shows the records as a pivot. See `GridOptions.pivot`. A change recreates the grid. */
    pivot: { type: Object as PropType<GridOptions<AnyRecord>['pivot']> },
    /** Lets the user set the widths of a pivot's columns. See `GridOptions.pivotResize`. A change recreates the grid. */
    pivotResize: { type: Boolean },
    /** `gridPivot` from `@flowact/grid`, which `pivot` needs. See `GridOptions.pivotEngine`. A change recreates the grid. */
    pivotEngine: { type: Function as PropType<GridOptions<AnyRecord>['pivotEngine']> },
    /** The provider's `loadComputed`, for a pivot the server computes. See `GridOptions.loadComputed`. A change recreates the grid. */
    loadComputed: { type: Function as PropType<GridOptions<AnyRecord>['loadComputed']> },
    /** A view saved from `getView`. See `GridOptions.view`. A change recreates the grid. */
    view: { type: Object as PropType<GridOptions<AnyRecord>['view']> },
    columns: { type: Array as PropType<readonly ColumnDef<AnyRecord>[]>, required: true },
    query: { type: Object as PropType<RowQuery<AnyRecord>> },
    rowHeight: { type: Number },
    /** Lets column titles break over several lines. See `GridOptions.headerWrap`. A change recreates the grid. */
    headerWrap: { type: Boolean },
    label: { type: String },
    treeColumn: { type: String },
    headerFilters: { type: Boolean },
    /** Classes of a row element. See `GridOptions.rowClass`. Keep the same function between renders. */
    rowClass: { type: Function as PropType<GridOptions<AnyRecord>['rowClass']> },
    /** How tall record rows are. See `GridOptions.rowHeights`. Keep the same function between renders. */
    rowHeights: { type: [String, Function] as PropType<GridOptions<AnyRecord>['rowHeights']> },
    /** Finds rows by the text they show. See `GridOptions.search`. A value equal in content changes nothing. */
    search: { type: Object as PropType<GridSearch> },
    columnState: { type: Object as PropType<ColumnState> },
    /** On by itself once `selection` or `@selection-change` is given without `cellSelection`. See `GridOptions.rowSelection`. */
    rowSelection: { type: Boolean, default: undefined },
    checkboxSelection: { type: Boolean },
    cellSelection: { type: Boolean },
    /** The headers in a copy, and cutting cells. See `GridOptions.clipboard`. A change recreates the grid. */
    clipboard: { type: Object as PropType<GridOptions<AnyRecord>['clipboard']> },
    /** Shows the count, sum, average, minimum and maximum of the selected cells under the rows. See `GridOptions.selectionSummary`. A change recreates the grid. */
    selectionSummary: { type: Boolean },
    /** What select all means in range mode. See `GridOptions.selectAll`. A change recreates the grid. */
    selectAll: { type: String as PropType<NonNullable<GridOptions<AnyRecord>['selectAll']>> },
    selection: { type: [Array, Object] as PropType<GridOptions<AnyRecord>['selection']> },
    /** The page of rows shown. See `GridOptions.page`. */
    page: { type: Object as PropType<GridOptions<AnyRecord>['page']> },
    /** The records whose detail is open. See `GridOptions.openDetails`. */
    openDetails: { type: Array as PropType<GridOptions<AnyRecord>['openDetails']> },
    /** Keeps the headers of the groups scrolled through at the top of the rows. See `GridOptions.stickyGroups`. A change recreates the grid. */
    stickyGroups: { type: Boolean },
    /** Edits every cell of a row at once. See `GridOptions.rowEditing`. A change recreates the grid. */
    rowEditing: { type: Boolean },
    /** Adds a column that numbers the rows as shown. See `GridOptions.rowNumbers`. A change recreates the grid. */
    rowNumbers: { type: Boolean },
    /** Marks a cell for a moment when its value changes from outside. See `GridOptions.flashChanges`. A change recreates the grid. */
    flashChanges: { type: Boolean },
    /** Notes on single cells: pass `gridNotes`, made once. See `GridOptions.notes`. A change recreates the grid. */
    notes: { type: Function as PropType<GridOptions<AnyRecord>['notes']> },
    /** Columns the user makes out of the others: pass `gridCalculated()`, made once. See `GridOptions.calculatedColumns`. A change recreates the grid. */
    calculatedColumns: { type: Function as PropType<GridOptions<AnyRecord>['calculatedColumns']> },
    /** Looks cells get by rules in the column state: pass `gridFormatRules()`, made once. See `GridOptions.formatRules`. A change recreates the grid. */
    formatRules: { type: Function as PropType<GridOptions<AnyRecord>['formatRules']> },
    /** Header bands the user collapses and moves: pass `gridBands()`. See `GridOptions.bands`. A change recreates the grid. */
    bands: { type: Object as PropType<GridOptions<AnyRecord>['bands']> },
    /** Shows each group's aggregates under their columns. See `GridOptions.groupTotals`. A change recreates the grid. */
    groupTotals: { type: String as PropType<GridOptions<AnyRecord>['groupTotals']> },
    /** Makes the grid as tall as its rows, scrolled by the page. See `GridOptions.autoHeight`. A change recreates the grid. */
    autoHeight: { type: Boolean },
    /** Records that stay above or below the rows while those scroll, and where the summary row stands. See `GridOptions.pinnedRows`. */
    pinnedRows: { type: Object as PropType<GridOptions<AnyRecord>['pinnedRows']> },
    /** Lets the user move rows; the order is kept in a field. See `GridOptions.rowOrder`. A change recreates the grid. */
    rowOrder: { type: Object as PropType<GridOptions<AnyRecord>['rowOrder']> },
    /** The zone `time` columns show, filter, and write times in. See `GridOptions.zone`. A change recreates the grid. */
    zone: { type: String },
    calendar: { type: Object as PropType<GridOptions<AnyRecord>['calendar']> },
    /** The date, time, and number cells' locale. See `GridOptions.locale`. A change recreates the grid. */
    locale: { type: String },
    hourCycle: { type: String as PropType<GridOptions<AnyRecord>['hourCycle']> },
    calendarSystem: { type: String },
    timeEditorMessages: { type: Object as PropType<GridOptions<AnyRecord>['timeEditorMessages']> },
    /** The cell editors' date grid and its first weekday. See `GridOptions.dateGrid`. A change recreates the grid. */
    dateGrid: { type: Function as PropType<GridOptions<AnyRecord>['dateGrid']> },
    /** The date and time inputs as the suite's own sections. See `GridOptions.segmentedInput`. A change recreates the grid. */
    segmentedInput: { type: Function as PropType<GridOptions<AnyRecord>['segmentedInput']> },
    weekStart: { type: Number },
    /** Replaces some or all of the grid's `DEFAULT_MESSAGES`. A change recreates the grid. */
    messages: { type: Object as PropType<Partial<GridMessages>> },
    icons: { type: Object as PropType<IconMap> },
    /** Vue editors by the name a column gives in `editor`. Names are read when the grid is created. */
    editors: { type: Object as PropType<Readonly<Record<string, GridEditor>>> },
  },
  emits: {
    focusChange: (_: GridFocus) => true,
    columnStateChange: (_: ColumnState) => true,
    selectionChange: (_: GridSelection | GridQuerySelection) => true,
    open: (_: OpenInfo<AnyRecord>) => true,
    menu: (_: MenuInfo<AnyRecord>) => true,
    paste: (_: PasteResult) => true,
    selectionSummaryChange: (_: SelectionSummary | null) => true,
    pageChange: (_: GridPageInfo) => true,
    openDetailsChange: (_: readonly Id[]) => true,
    rowsChange: (_: DerivedRows) => true,
    queryChange: (_: RowQuery<AnyRecord>) => true,
  },
  setup(asked, { emit, slots }) {
    const props = useInLanguage('grid', asked);
    const instance = getCurrentInstance()!;
    const host = ref<HTMLElement | null>(null);
    const teleports = createTeleports();
    const engine = shallowRef<GridEngine<AnyRecord> | null>(null);

    const columnsOf = (cols: readonly ColumnDef<AnyRecord>[]): ColumnDef<AnyRecord>[] => slotColumns(cols, slots, teleports);

    const rowDetail: RowDetailFactory<AnyRecord> = (el, at) => {
      const show = (next: typeof at): void => teleports.set(el, () => slots.rowDetail?.(next));
      show(at);
      return { update: show, unmount: () => teleports.delete(el) };
    };

    const create = (): void => {
      const { editors } = props;
      engine.value = createGrid(host.value as HTMLElement, {
        ...defined(props, OPTIONS),
        // The grid always gets a handler, so without one of the app's it is told that no rows are to be selected.
        ...(!instance.vnode.props?.['onSelectionChange'] && !props.selection && { rowSelection: props.rowSelection ?? false }),
        columns: columnsOf(props.columns),
        ...(slots.rowDetail && { rowDetail }),
        editors: Object.fromEntries(Object.keys(editors ?? {}).map((name) => [name, vueEditor(teleports, () => props.editors?.[name])])),
        onFocusChange: (f) => emit('focusChange', f),
        onColumnStateChange: (s) => emit('columnStateChange', s),
        onSelectionChange: (s) => emit('selectionChange', s),
        onOpen: (o) => emit('open', o),
        ...(instance.vnode.props?.['onMenu'] && { onMenu: (m) => emit('menu', m) }),
        onPaste: (r) => emit('paste', r),
        onSelectionSummaryChange: (v) => emit('selectionSummaryChange', v),
        onPageChange: (v) => emit('pageChange', v),
        onOpenDetailsChange: (v) => emit('openDetailsChange', v),
        onRowsChange: (r) => emit('rowsChange', r),
        onQueryChange: (q) => emit('queryChange', q),
      });
    };
    const destroy = (): void => {
      engine.value?.destroy();
      engine.value = null;
      teleports.clear();
    };

    onMounted(create);
    onBeforeUnmount(destroy);
    /** The list the view was made from: a render that built one of these options again with the content it had is no change. */
    let kept: readonly unknown[] = [];
    watch(
      () => (kept = keep(kept, CREATE.map((k) => props[k]))),
      () => {
        destroy();
        create();
      },
    );
    watch(() => props.columns, (cols) => engine.value?.setColumns(columnsOf(cols)));
    watch(() => props.rowClass, (c) => engine.value?.setRowClass(c));
    watch(() => props.rowHeights, (h) => engine.value?.setRowHeights(h));
    watch(() => props.search, (s) => engine.value?.setSearch(s ?? null));
    watch(() => props.query, (q) => engine.value?.setQuery(q ?? {}));
    watch(() => props.columnState, (s) => s && engine.value?.setColumnState(s));
    watch(() => props.selection, (s) => s && engine.value?.setSelection(s));
    watch(() => props.page, (v) => engine.value?.setPage(v ?? null));
    watch(() => props.openDetails, (v) => engine.value?.setOpenDetails(v ?? []));
    watch(() => props.pinnedRows, (v) => engine.value?.setPinnedRows(v ?? {}));
    return { filled: props as unknown as GridOptions<AnyRecord>, engine, host, teleports };
  },
  expose: ['engine'],
  render() {
    return hostNode(this.firstView, () => gridFirstView({ ...defined(this.filled, OPTIONS), columns: this.columns, rowDetail: this.$slots.rowDetail }, this.firstView), this.teleports.nodes());
  },
});

const PANEL_CREATE = keysOf(PIVOT_PANEL, 'recreate');
const PANEL_OPTIONS = keysOf(PIVOT_PANEL, 'recreate', 'setter');

/**
 * The grid's pivot settings panel (`createPivotPanel`). `columns`, `pivot`, and `columnState` go through its setters,
 * so the panel and its focus survive them. Emits `pivotChange` and `columnStateChange`: bind the grid's `pivot` and
 * `columnState` to the same values. The panel instance is exposed as `engine`.
 */
export const PivotPanel = /* @__PURE__ */ defineComponent({
  name: 'FsPivotPanel',
  props: {
    columns: { type: Array as PropType<readonly ColumnDef<AnyRecord>[]>, required: true },
    pivot: { type: Object as PropType<GridPivot>, required: true },
    columnState: { type: Object as PropType<ColumnState> },
    /** The grid's `locale` and `calendarSystem`. See `PivotPanelOptions.locale`. A change recreates the panel. */
    locale: { type: String },
    calendarSystem: { type: String },
    /** Offers running totals and a column's own `aggregate` function. A change recreates the panel. */
    moreValues: { type: Boolean },
    /** `pivotTopSettings`. See `PivotPanelOptions.topMembers`. A change recreates the panel. */
    topMembers: { type: Function as unknown as PropType<PivotPanelOptions<AnyRecord>['topMembers']> },
    /** Values the user writes out of aggregates: pass `gridCalculated()`, made once. See `PivotPanelOptions.calculatedColumns`. */
    calculatedColumns: { type: Function as PropType<GridOptions<AnyRecord>['calculatedColumns']> },
    /** Replaces some or all of `DEFAULT_PIVOT_PANEL_MESSAGES`. A change recreates the panel. */
    messages: { type: Object as PropType<Partial<PivotPanelMessages>> },
    icons: { type: Object as PropType<IconMap> },
  },
  emits: {
    pivotChange: (_: GridPivot) => true,
    columnStateChange: (_: ColumnState) => true,
  },
  setup(asked, { emit }) {
    const props = useInLanguage('pivotPanel', asked);
    const host = ref<HTMLElement | null>(null);
    const engine = shallowRef<PivotPanelEngine<AnyRecord> | null>(null);
    const create = (): void => {
      engine.value = createPivotPanel(host.value as HTMLElement, {
        ...defined(props, PANEL_OPTIONS),
        onPivotChange: (p) => emit('pivotChange', p),
        onColumnStateChange: (s) => emit('columnStateChange', s),
      });
    };
    const destroy = (): void => {
      engine.value?.destroy();
      engine.value = null;
    };
    onMounted(create);
    onBeforeUnmount(destroy);
    /** The list the view was made from: a render that built one of these options again with the content it had is no change. */
    let kept: readonly unknown[] = [];
    watch(
      () => (kept = keep(kept, PANEL_CREATE.map((k) => props[k]))),
      () => {
        destroy();
        create();
      },
    );
    watch(() => props.columns, (c) => engine.value?.setColumns(c));
    watch(() => props.pivot, (p) => engine.value?.setPivot(p));
    watch(() => props.columnState, (s) => s && engine.value?.setColumnState(s));
    return { engine, host };
  },
  expose: ['engine'],
  render() {
    return h('div', { ref: 'host' });
  },
});

const FILTER_CREATE = keysOf(FILTER_PANEL, 'recreate');
const FILTER_OPTIONS = keysOf(FILTER_PANEL, 'recreate', 'setter');

/**
 * The grid's filter tree panel (`createFilterPanel`). `columns` and `where` go through its setters, so the panel and
 * its focus survive them. Emits `whereChange`: put it into the grid's column state as `where`, and bind `where` back
 * to the state the grid reports, which drops a tree it cannot apply. The panel instance is exposed as `engine`.
 */
export const FilterPanel = /* @__PURE__ */ defineComponent({
  name: 'FsFilterPanel',
  props: {
    columns: { type: Array as PropType<readonly ColumnDef<AnyRecord>[]>, required: true },
    where: { type: Object as PropType<FilterNode> },
    /** The grid's `support` in range mode. See `FilterPanelOptions.support`. A change recreates the panel. */
    support: { type: Object as PropType<QuerySupport> },
    /** Holds every change until the Apply button is pressed. See `FilterPanelOptions.apply`. A change recreates the panel. */
    apply: { type: Boolean },
    /** The grid's `locale`, which says how a number is typed. See `FilterPanelOptions.locale`. A change recreates the panel. */
    locale: { type: String },
    /** Replaces some or all of `DEFAULT_FILTER_PANEL_MESSAGES`. A change recreates the panel. */
    messages: { type: Object as PropType<Partial<FilterPanelMessages>> },
    icons: { type: Object as PropType<IconMap> },
  },
  emits: {
    whereChange: (_: FilterNode | undefined) => true,
  },
  setup(asked, { emit }) {
    const props = useInLanguage('filterPanel', asked);
    const host = ref<HTMLElement | null>(null);
    const engine = shallowRef<FilterPanelEngine<AnyRecord> | null>(null);
    const create = (): void => {
      engine.value = createFilterPanel(host.value as HTMLElement, {
        ...defined(props, FILTER_OPTIONS),
        onWhereChange: (w) => emit('whereChange', w),
      });
    };
    const destroy = (): void => {
      engine.value?.destroy();
      engine.value = null;
    };
    onMounted(create);
    onBeforeUnmount(destroy);
    /** The list the view was made from: a render that built one of these options again with the content it had is no change. */
    let kept: readonly unknown[] = [];
    watch(
      () => (kept = keep(kept, FILTER_CREATE.map((k) => props[k]))),
      () => {
        destroy();
        create();
      },
    );
    watch(() => props.columns, (c) => engine.value?.setColumns(c));
    watch(() => props.where, (w) => engine.value?.setWhere(w));
    return { engine, host };
  },
  expose: ['engine'],
  render() {
    return h('div', { ref: 'host' });
  },
});

const COLUMN_CREATE = keysOf(COLUMN_PANEL, 'recreate');
const COLUMN_OPTIONS = keysOf(COLUMN_PANEL, 'recreate', 'setter');

/**
 * The grid's column panel (`createColumnPanel`). `columns` and `columnState` go through its setters, so the panel and
 * its focus survive them. Emits `columnStateChange`: bind the grid's `columnState` to the same value, and take what the
 * grid emits too. The panel instance is exposed as `engine`.
 */
export const ColumnPanel = /* @__PURE__ */ defineComponent({
  name: 'FsColumnPanel',
  props: {
    columns: { type: Array as PropType<readonly ColumnDef<AnyRecord>[]>, required: true },
    columnState: { type: Object as PropType<ColumnState> },
    /** What Reset goes back to. See `ColumnPanelOptions.firstState`. A change recreates the panel. */
    firstState: { type: Object as PropType<ColumnState> },
    /** Replaces some or all of `DEFAULT_COLUMN_PANEL_MESSAGES`. A change recreates the panel. */
    messages: { type: Object as PropType<Partial<ColumnPanelMessages>> },
    icons: { type: Object as PropType<IconMap> },
  },
  emits: {
    columnStateChange: (_: ColumnState) => true,
  },
  setup(asked, { emit }) {
    const props = useInLanguage('columnPanel', asked);
    const host = ref<HTMLElement | null>(null);
    const engine = shallowRef<ColumnPanelEngine<AnyRecord> | null>(null);
    const create = (): void => {
      engine.value = createColumnPanel(host.value as HTMLElement, {
        ...defined(props, COLUMN_OPTIONS),
        onColumnStateChange: (s) => emit('columnStateChange', s),
      });
    };
    const destroy = (): void => {
      engine.value?.destroy();
      engine.value = null;
    };
    onMounted(create);
    onBeforeUnmount(destroy);
    /** The list the view was made from: a render that built one of these options again with the content it had is no change. */
    let kept: readonly unknown[] = [];
    watch(
      () => (kept = keep(kept, COLUMN_CREATE.map((k) => props[k]))),
      () => {
        destroy();
        create();
      },
    );
    watch(() => props.columns, (c) => engine.value?.setColumns(c));
    watch(() => props.columnState, (s) => s && engine.value?.setColumnState(s));
    return { engine, host };
  },
  expose: ['engine'],
  render() {
    return h('div', { ref: 'host' });
  },
});
