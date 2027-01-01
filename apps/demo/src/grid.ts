import { createStore, type DerivedRows, type RowQuery } from '@flowact/data';
import { EDITORS, EMPTY_SELECTION, createGrid, type ColumnDef, type ColumnState, type EditorFactory, type GridFocus, type GridOptions, type GridQuerySelection, type GridSelection, type PasteResult } from '@flowact/grid';
import { exportControl } from './grid-export.ts';
import { searchBox } from './grid-search-box.ts';
import { bandLevels, componentLog as log, columns as gridColumns, editColumns, gridEvents, highRowClass, logMenu, logOpen, longHeaders, makeItems, monthQuery, nameQuery, rowHeightsOf, searchOf, summaryColumn, query as itemQuery, requireName, withBands, type GridDemo, type GridEventName, type Item } from './grid-scenario.ts';
import { customMessages, GRID, LOCALE } from './messages.ts';

const params = new URLSearchParams(location.search);
const n = Number(params.get('rows') ?? 10_000);
const saved = params.get('state');
/** `none`, `all` (checkbox column and cell ranges), `rows` (checkbox column, clicks select rows), or `controlled` (as `all`, applied only while at most three rows are selected). */
const mode = params.get('select') ?? document.documentElement.dataset.select ?? 'none';
/** The editing page (`data-edit`) adds validators and the checkbox and multiline columns. */
const editing = document.documentElement.dataset.edit !== undefined;
const query = params.get('group') === 'month' ? monthQuery(LOCALE) : itemQuery;

/** Region cells through `mount`, counted like the wrapper pages' cell components. */
const regionCell: ColumnDef<Item>['mount'] = (el, cell) => {
  const span = document.createElement('span');
  span.dataset.parent = 'vanilla';
  span.textContent = String(cell.value);
  el.append(span);
  log.mounted++;
  let live = true;
  return {
    update: (next) => void (span.textContent = String(next.value)),
    unmount() {
      if (!live) log.twice++;
      live = false;
      span.remove();
      log.unmounted++;
    },
  };
};
/** The built-in text editor, counted like the wrapper pages' editor components. */
const textEditor = EDITORS.text as EditorFactory<Item>;
const nameEditor: EditorFactory<Item> = (ctx) => {
  log.editors++;
  return { ...textEditor(ctx), destroy: () => void log.editors-- };
};
/** `aggregate`: the Region count, Estimate h sum, Spent h average, and Week 20 maximum in group rows and the summary row. */
const aggregates: Readonly<Record<string, ColumnDef<Item>['aggregate']>> = params.has('aggregate') ? { region: 'count', m1: 'sum', m2: 'avg', m26: 'max' } : {};
/** `?classes`: the class hooks. A row of 900 h or more and a North cell get a class; both say so in their text too. */
const classes = params.has('classes');
const headerWrap = params.has('headerWrap');
/** `?rows-tall=`: record rows as tall as their content (see `rowHeightsOf`), with a wrapping Summary column to measure. */
const rowHeights = rowHeightsOf(params);
const withSummary = (cols: readonly ColumnDef<Item>[]): readonly ColumnDef<Item>[] => (rowHeights ? [cols[0] as ColumnDef<Item>, summaryColumn, ...cols.slice(1)] : cols);
/**
 * `?parse`: a Code column whose `parse` takes two letters and refuses everything else, an empty value included, as a
 * duration column does. A gesture that writes an empty cell there is refused rather than clearing it.
 */
const codeColumn: ColumnDef<Item> = {
  id: 'code',
  header: 'Code',
  width: 90,
  value: (r) => r.region.slice(0, 2).toUpperCase(),
  parse: (text) => (/^[A-Za-z]{2}$/.test(text.trim()) ? text.trim().toUpperCase() : new Error('Code is two letters')),
  set: (r, v) => ({ ...r, region: typeof v === 'string' ? v : r.region }),
};
const withCode = (cols: readonly ColumnDef<Item>[]): readonly ColumnDef<Item>[] => (params.has('parse') ? [...cols, codeColumn] : cols);
const columns = withCode(withSummary(withBands(editing ? editColumns : gridColumns, bandLevels(params)))).map((c): ColumnDef<Item> => {
  const col = c.id === 'region' ? { ...c, mount: regionCell } : c.id === 'name' && !editing ? { ...c, editor: 'name', validate: requireName } : c;
  const aggregate = aggregates[c.id];
  const full = aggregate ? { ...col, aggregate } : col;
  return classes && c.id === 'region' ? { ...full, cellClass: (v) => (v === 'North' ? 'demo-cell-north' : undefined) } : full;
});
const store = createStore<Item>({ getId: (r) => r.id, records: makeItems(n) });
/** `?locked`: the source keeps every third record out of editing, so a cell of one is read-only while its neighbours are not. */
const source = params.has('locked') ? (Object.assign(Object.create(store) as typeof store, { editable: (id: Item['id']) => Number(id) % 3 !== 1 }) as typeof store) : store;
const focusLog: GridFocus[] = [];
const stateLog: ColumnState[] = [];
const selectionLog: (GridSelection | GridQuerySelection)[] = [];
const pasteLog: PasteResult[] = [];
const rowsLog: DerivedRows[] = [];
const queryLog: RowQuery<Item>[] = [];
const on =
  <T,>(log: T[], name: GridEventName) =>
  (value: T): void => {
    log.push(value);
    gridEvents.push([name, value]);
  };

const selecting: Partial<GridOptions<Item>> =
  mode === 'none'
    ? {}
    : {
        checkboxSelection: true,
        cellSelection: mode !== 'rows',
        ...(mode === 'controlled' ? { selection: EMPTY_SELECTION } : {}),
        onSelectionChange: (s) => {
          on(selectionLog, 'selection')(s);
          if (mode === 'controlled' && (s.ids?.length ?? 0) <= 3) grid.setSelection(s);
        },
        onPaste: on(pasteLog, 'paste'),
      };

/** The columns the grid was given: the long titles when the header wrap mode is on. */
const shown = headerWrap ? longHeaders(columns) : columns;
performance.mark('fs:render-start');
const grid = createGrid(document.getElementById('root') as HTMLElement, {
  source,
  columns: shown,
  query,
  label: 'Items',
  ...(headerWrap && { headerWrap: true }),
  treeColumn: 'name',
  headerFilters: true,
  ...(classes && { rowClass: highRowClass }),
  ...(rowHeights && { rowHeights }),
  editors: { name: nameEditor },
  ...(customMessages && { messages: GRID }),
  ...LOCALE,
  ...(saved ? { columnState: JSON.parse(saved) as ColumnState } : {}),
  onFocusChange: on(focusLog, 'focus'),
  onColumnStateChange: on(stateLog, 'columnState'),
  onRowsChange: on(rowsLog, 'rows'),
  onQueryChange: on(queryLog, 'query'),
  onOpen: logOpen,
  onMenu: logMenu,
  ...selecting,
});
performance.mark('fs:first-render');

const demo: GridDemo = {
  columns: (k) => grid.setColumns(columns.slice(0, k)),
  rowClass: () => grid.setRowClass(highRowClass),
  rowHeights: (h) => grid.setRowHeights(h),
  filter: (text) => grid.setQuery(nameQuery(text)),
  search: (text) => void grid.setSearch(searchOf(text)),
  columnState: (s) => grid.setColumnState(s),
  selection: (s) => grid.setSelection(s),
  unmount: () => grid.destroy(),
};

exportControl(() => grid, 'items');
searchBox(demo.search, () => grid);
Object.assign(window, { grid, store, gridEvents, focusLog, stateLog, selectionLog, pasteLog, rowsLog, queryLog, columns: shown, query, demo, log });
