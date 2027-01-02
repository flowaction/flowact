'use client';

/**
 * React wrapper over the framework-free grid. Prop changes go through the grid's setters, so the
 * grid, its scroll position, and its focus survive them. Cells of columns with `cell` and editors
 * named in `editors` render through portals, inside the caller's React tree.
 */
import type { Id, Scalar } from '@flowact/data';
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
  type ColumnPanelOptions,
  type EditorContext,
  type EditorFactory,
  type FilterPanel as FilterPanelEngine,
  type FilterPanelOptions,
  type GridOptions,
  type Grid as GridEngine,
  type PivotPanel as PivotPanelEngine,
  type PivotPanelOptions,
  type RowDetailFactory,
  type FirstViewOptions,
} from '@flowact/grid';
import { createElement, useImperativeHandle, useMemo, useRef, type ComponentType, type CSSProperties, type ReactNode, type Ref } from 'react';
import { hostContent } from './first-view.ts';
import { useInLanguage } from './language.tsx';
import { COLUMN_PANEL, FILTER_PANEL, GRID, keysOf, PIVOT_PANEL } from './options.ts';
import { useRecreate } from './recreate.ts';
import { usePortals, type Portals } from './portals.ts';
import { takesRef, useLayoutEffect } from './ref.ts';

export interface GridColumn<R> extends ColumnDef<R> {
  /** Renders the cell as React content, in place of `render`. Copy still uses `format`. */
  readonly cell?: (value: Scalar, record: R) => ReactNode;
}

export interface GridEditorProps<R> {
  /** The starting draft: the key that started the edit, else the cell's value. */
  readonly value: Scalar;
  /** The printable key that started the edit; '' for Backspace or Delete; null for Enter, F2, or a double-click. */
  readonly typed: string | null;
  readonly column: ColumnDef<R>;
  readonly record: R;
  /** Reports the draft. Call on every change; Enter and Tab commit the last value reported. */
  readonly onChange: (draft: Scalar) => void;
  /** The accessible name and the invalid, busy, and description states the grid gives the editor. Spread onto the control. */
  readonly aria: Readonly<Record<string, string>>;
}

export interface GridEditor<R> {
  readonly component: ComponentType<GridEditorProps<R>>;
  /** Keys the editor keeps for itself, such as Shift+Enter in a multiline editor. Other keys commit (Enter, Tab) or cancel (Escape). */
  readonly ownsKey?: (e: KeyboardEvent) => boolean;
  /** True for an element outside the editor that is part of it, such as a list drawn under the body: focus there does not end the edit. An element named by the editor's `aria-controls` or `aria-owns` needs no answer. */
  readonly ownsFocus?: (el: Element) => boolean;
}

export interface GridProps<R> extends Omit<GridOptions<R>, 'columns' | 'editors' | 'rowDetail'> {
  readonly columns: readonly GridColumn<R>[];
  /** React editors by the name a column gives in `editor`. Names are read when the grid is created. */
  readonly editors?: Readonly<Record<string, GridEditor<R>>>;
  /** Draws the detail area of a record. See `GridOptions.rowDetail`. Whether the grid has one is read when it is created. */
  readonly rowDetail?: (record: R, id: Id) => ReactNode;
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `true`, or `{ rows, nonce }`: at most `rows` of them, default 50, and the CSP nonce of the table's `<style>`. Default none.
   */
  readonly firstView?: boolean | FirstViewOptions | undefined;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<GridEngine<R>>;
}

const CREATE = keysOf(GRID, 'recreate');

export const FOCUSABLE = 'input, select, textarea, button, [contenteditable], [tabindex]';

/**
 * A React editor renders after the grid asks for it, into a plain host element. The grid pushes its
 * ARIA into the `aria` prop, and focus waits for the control to exist.
 */
function reactEditor<R>(portals: Portals, editor: () => GridEditor<R> | undefined): EditorFactory<R> {
  return (ctx: EditorContext<R>): CellEditor => {
    const spec = editor();
    if (!spec) throw new Error(`No React editor for column ${ctx.column.id}`);
    const Editor = spec.component;
    const host = ctx.doc.createElement('div');
    let draft: Scalar = ctx.typed ?? ctx.value;
    let aria: Readonly<Record<string, string>> = {};
    const onChange = (v: Scalar): void => {
      draft = v;
      ctx.changed();
    };
    const value = draft;
    const render = (): ReactNode => createElement(Editor, { value, typed: ctx.typed, column: ctx.column, record: ctx.record, onChange, aria });
    portals.set(host, render);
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
        if (!focus()) portals.afterFlush(focus);
      },
      aria(next) {
        aria = next;
        portals.refresh();
      },
      destroy: () => portals.delete(host),
    };
  };
}

/** Columns with `cell` become columns whose `mount` renders the cell through a portal. */
export function cellColumns<R>(columns: readonly GridColumn<R>[], portals: Portals): ColumnDef<R>[] {
  return columns.map((c): ColumnDef<R> => {
    const { cell } = c;
    if (!cell) return c;
    const show = (el: HTMLElement, at: CellContext<R>): void => portals.set(el, () => cell(at.value, at.record));
    return {
      ...c,
      mount(el, at) {
        show(el, at);
        return { update: (next) => show(el, next), unmount: () => portals.delete(el) };
      },
    };
  });
}

export const Grid = /* @__PURE__ */ takesRef(function Grid<R>(asked: GridProps<R>): ReactNode {
  const props = useInLanguage('grid', asked);
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<GridEngine<R> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const portals = usePortals();
  const columns = useMemo(() => cellColumns(props.columns, portals), [props.columns, portals]);
  /** What the grid shows now, so a render applies only the props that changed. */
  const applied = useRef({ columns, rowClass: props.rowClass, rowHeights: props.rowHeights, search: props.search, query: props.query, columnState: props.columnState, selection: props.selection, page: props.page, openDetails: props.openDetails, pinnedRows: props.pinnedRows });
  const recreate = useRecreate(CREATE.map((k) => props[k]));

  useLayoutEffect(() => {
    const p = latest.current;
    const { className: _c, style: _s, ref: _r, firstView: _f, editors, rowDetail, ...options } = p;
    const detail: RowDetailFactory<R> = (el, at) => {
      const show = (next: typeof at): void => portals.set(el, () => latest.current.rowDetail?.(next.record, next.id));
      show(at);
      return { update: show, unmount: () => portals.delete(el) };
    };
    const grid = createGrid<R>(host.current as HTMLDivElement, {
      ...options,
      // The grid always gets a handler, so without one of the app's it is told that no rows are to be selected.
      ...(!p.onSelectionChange && !p.selection && { rowSelection: p.rowSelection ?? false }),
      columns,
      ...(rowDetail && { rowDetail: detail }),
      editors: Object.fromEntries(Object.keys(editors ?? {}).map((name) => [name, reactEditor(portals, () => latest.current.editors?.[name])])),
      onColumnStateChange: (s) => latest.current.onColumnStateChange?.(s),
      onFocusChange: (f) => latest.current.onFocusChange?.(f),
      onSelectionChange: (s) => latest.current.onSelectionChange?.(s),
      onOpen: (o) => latest.current.onOpen?.(o),
      ...(latest.current.onMenu && { onMenu: (m) => latest.current.onMenu?.(m) }),
      onPaste: (r) => latest.current.onPaste?.(r),
      onSelectionSummaryChange: (v) => latest.current.onSelectionSummaryChange?.(v),
      onPageChange: (v) => latest.current.onPageChange?.(v),
      onOpenDetailsChange: (v) => latest.current.onOpenDetailsChange?.(v),
      onRowsChange: (r) => latest.current.onRowsChange?.(r),
      onQueryChange: (q) => latest.current.onQueryChange?.(q),
    });
    applied.current = { columns, rowClass: p.rowClass, rowHeights: p.rowHeights, search: p.search, query: p.query, columnState: p.columnState, selection: p.selection, page: p.page, openDetails: p.openDetails, pinnedRows: p.pinnedRows };
    engine.current = grid;
    return () => {
      engine.current = null;
      grid.destroy();
      portals.clear();
    };
  }, recreate);

  useImperativeHandle(props.ref, () => engine.current as GridEngine<R>, recreate);

  useLayoutEffect(() => {
    const grid = engine.current;
    const a = applied.current;
    if (!grid) return;
    if (columns !== a.columns) grid.setColumns(columns);
    if (props.rowClass !== a.rowClass) grid.setRowClass(props.rowClass);
    if (props.rowHeights !== a.rowHeights) grid.setRowHeights(props.rowHeights);
    // The grid drops a search equal to the one running, so a new object on every render costs nothing.
    if (props.search !== a.search) grid.setSearch(props.search ?? null);
    if (props.query !== a.query) grid.setQuery(props.query ?? {});
    if (props.columnState !== a.columnState && props.columnState) grid.setColumnState(props.columnState);
    if (props.selection !== a.selection && props.selection) grid.setSelection(props.selection);
    if (props.page !== a.page) grid.setPage(props.page ?? null);
    if (props.openDetails !== a.openDetails) grid.setOpenDetails(props.openDetails ?? []);
    if (props.pinnedRows !== a.pinnedRows) grid.setPinnedRows(props.pinnedRows ?? {});
    applied.current = { columns, rowClass: props.rowClass, rowHeights: props.rowHeights, search: props.search, query: props.query, columnState: props.columnState, selection: props.selection, page: props.page, openDetails: props.openDetails, pinnedRows: props.pinnedRows };
  });

  return (
    <>
      <div ref={host} className={props.className} style={{ height: '100%', ...props.style }} {...hostContent(props.firstView, () => gridFirstView(props, props.firstView))} />
      {portals.nodes()}
    </>
  );
});

export interface PivotPanelProps<R> extends PivotPanelOptions<R> {
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<PivotPanelEngine<R>>;
}

const PANEL_CREATE = keysOf(PIVOT_PANEL, 'recreate');

/**
 * The grid's pivot settings panel (`createPivotPanel`). `columns`, `pivot`, and `columnState` go through its setters,
 * so the panel and its focus survive them; pass the grid the same `pivot` and `columnState`, and pass back what
 * `onPivotChange` and `onColumnStateChange` give.
 */
export const PivotPanel = /* @__PURE__ */ takesRef(function PivotPanel<R>(asked: PivotPanelProps<R>): ReactNode {
  const props = useInLanguage('pivotPanel', asked);
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<PivotPanelEngine<R> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const applied = useRef({ columns: props.columns, pivot: props.pivot, columnState: props.columnState });
  const recreate = useRecreate(PANEL_CREATE.map((k) => props[k]));

  useLayoutEffect(() => {
    const p = latest.current;
    const { className: _c, style: _s, ref: _r, ...options } = p;
    const panel = createPivotPanel<R>(host.current as HTMLDivElement, {
      ...options,
      onPivotChange: (next) => latest.current.onPivotChange?.(next),
      onColumnStateChange: (s) => latest.current.onColumnStateChange?.(s),
    });
    applied.current = { columns: p.columns, pivot: p.pivot, columnState: p.columnState };
    engine.current = panel;
    return () => {
      engine.current = null;
      panel.destroy();
    };
  }, recreate);

  useImperativeHandle(props.ref, () => engine.current as PivotPanelEngine<R>, recreate);

  useLayoutEffect(() => {
    const panel = engine.current;
    const a = applied.current;
    if (!panel) return;
    if (props.columns !== a.columns) panel.setColumns(props.columns);
    if (props.pivot !== a.pivot) panel.setPivot(props.pivot);
    if (props.columnState !== a.columnState && props.columnState) panel.setColumnState(props.columnState);
    applied.current = { columns: props.columns, pivot: props.pivot, columnState: props.columnState };
  });

  return <div ref={host} className={props.className} style={props.style} />;
});

export interface FilterPanelProps<R> extends FilterPanelOptions<R> {
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<FilterPanelEngine<R>>;
}

const FILTER_CREATE = keysOf(FILTER_PANEL, 'recreate');

/**
 * The grid's filter tree panel (`createFilterPanel`). `columns` and `where` go through its setters, so the panel and
 * its focus survive them; put what `onWhereChange` gives into the grid's column state as `where`, and read `where`
 * back from the grid's state, which drops a tree it cannot apply.
 */
export const FilterPanel = /* @__PURE__ */ takesRef(function FilterPanel<R>(asked: FilterPanelProps<R>): ReactNode {
  const props = useInLanguage('filterPanel', asked);
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<FilterPanelEngine<R> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const applied = useRef({ columns: props.columns, where: props.where });
  const recreate = useRecreate(FILTER_CREATE.map((k) => props[k]));

  useLayoutEffect(() => {
    const p = latest.current;
    const { className: _c, style: _s, ref: _r, ...options } = p;
    const panel = createFilterPanel<R>(host.current as HTMLDivElement, { ...options, onWhereChange: (next) => latest.current.onWhereChange?.(next) });
    applied.current = { columns: p.columns, where: p.where };
    engine.current = panel;
    return () => {
      engine.current = null;
      panel.destroy();
    };
  }, recreate);

  useImperativeHandle(props.ref, () => engine.current as FilterPanelEngine<R>, recreate);

  useLayoutEffect(() => {
    const panel = engine.current;
    const a = applied.current;
    if (!panel) return;
    if (props.columns !== a.columns) panel.setColumns(props.columns);
    if (props.where !== a.where) panel.setWhere(props.where);
    applied.current = { columns: props.columns, where: props.where };
  });

  return <div ref={host} className={props.className} style={props.style} />;
});

export interface ColumnPanelProps<R> extends ColumnPanelOptions<R> {
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<ColumnPanelEngine<R>>;
}

const COLUMN_CREATE = keysOf(COLUMN_PANEL, 'recreate');

/**
 * The grid's column panel (`createColumnPanel`). `columns` and `columnState` go through its setters, so the panel and
 * its focus survive them; give the grid the same `columnState`, and take back what `onColumnStateChange` of both gives.
 */
export const ColumnPanel = /* @__PURE__ */ takesRef(function ColumnPanel<R>(asked: ColumnPanelProps<R>): ReactNode {
  const props = useInLanguage('columnPanel', asked);
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<ColumnPanelEngine<R> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const applied = useRef({ columns: props.columns, columnState: props.columnState });
  const recreate = useRecreate(COLUMN_CREATE.map((k) => props[k]));

  useLayoutEffect(() => {
    const p = latest.current;
    const { className: _c, style: _s, ref: _r, ...options } = p;
    const panel = createColumnPanel<R>(host.current as HTMLDivElement, { ...options, onColumnStateChange: (s) => latest.current.onColumnStateChange?.(s) });
    applied.current = { columns: p.columns, columnState: p.columnState };
    engine.current = panel;
    return () => {
      engine.current = null;
      panel.destroy();
    };
  }, recreate);

  useImperativeHandle(props.ref, () => engine.current as ColumnPanelEngine<R>, recreate);

  useLayoutEffect(() => {
    const panel = engine.current;
    const a = applied.current;
    if (!panel) return;
    if (props.columns !== a.columns) panel.setColumns(props.columns);
    if (props.columnState !== a.columnState && props.columnState) panel.setColumnState(props.columnState);
    applied.current = { columns: props.columns, columnState: props.columnState };
  });

  return <div ref={host} className={props.className} style={props.style} />;
});
