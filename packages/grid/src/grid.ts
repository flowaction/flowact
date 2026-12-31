/**
 * Framework-free data grid. Rows come from deriveRows (records with tree levels, full-width group
 * rows). One scroll container virtualizes rows on a fixed axis and unpinned columns on a measured
 * axis; the header rows and pinned columns are CSS sticky inside it, so nothing syncs scroll
 * positions in script. ARIA and keyboard follow the APG grid and treegrid patterns, with the
 * header rows as the first rows of the grid and the summary row, when a column has an aggregate, as the last.
 */
import { deriveRows, historyKey, refuseWhere, sameValue, type BucketUnit, type ColumnFilter, type ComputeRequest, type ComputeResult, type Connection, type PivotRequest, type DerivedRows, type FilterNode, type FilterSupport, type Id, type QuerySupport, type Row, type RowQuery, type RowSource, type RowWindow, type Scalar, type ServerQuery } from '@flowact/data';
import { activeIn, announce as sayIn, dropFirstView, placeInOrder, rootOf, type OpenInfo } from '@flowact/dom';
import type { Sheet } from '@flowact/export';
import { AmbiguousTimeError, type DateTextOptions } from '@flowact/time';
import { DEFAULT_MESSAGES as TIME_MESSAGES, type TimeEditorMessages, type TimeEditorOptions } from '@flowact/time-editor';
import {
  MAX_EXTENT_PX,
  ROW_OVERSCAN_PX,
  axisExtent,
  createScrollAxis,
  createScrollCap,
  fixedAxis,
  itemAt,
  itemStart,
  measuredAxis,
  mountIndices,
  moveFocus,
  type Axis,
  type CellFocus,
  type NavKey,
  type ScrollCap,
} from '@flowact/virtual';
import { openBranches, type Branches } from './branches.ts';
import { bandDepth, bandsOf, cellText, createFinder, cycleSort, filterOf, flexed, groupings, localRead, localText, moveBeside, moveStep, normalizeState, optionText, queryOf, resolveColumn, screenText, searchWords, putWidth, setFilter, setHidden, setPin, setWidth, whereRefusal, type CellText, type CellView, type Column, type ColumnDef, type ColumnGroup, type ColumnSetting, type ColumnState, type Finder, type Pin } from './columns.ts';
import { IDLE, transition, type EditEvent, type EditState } from './edit.ts';
import { DEFAULT_EDITOR, EDITORS, type CellEditor, type EditorFactory } from './editors.ts';
import { FILTER_STYLE, filterEditors, labelSetButton } from './filters.ts';
import { groupItems, groupLevels } from './group.ts';
import { DEFAULT_MESSAGES, type GridFound, type GridMessages } from './messages.ts';
import { MAX_CELLS, NO_SERIES, PIVOT_ROWS, type GridPivot, type GridPivotEngine, type PivotBand, type PivotLine, type PivotSeries, type PivotView, type pivotPlan } from './pivot.ts';
import { createPopup } from './popup.ts';
import { aggText, groupLabel, sheetOf, text, type SheetFormat, type SheetOptions } from './sheet.ts';
import { foldsOf, pivotOf, STATE, viewOf, type GridState, type GridView } from './state.ts';
import { groupSpans, placeRows, topRows, type GridPage, type GridPageInfo, type GroupSpan, type PinnedRows, type Tops } from './rows.ts';
import { planRowMove, rankedIds, rankingOf, type RowOrder, type RowPlace } from './order.ts';
import {
  EMPTY_SELECTION,
  clearRanges,
  clipSelection,
  copyBlock,
  deselectCell,
  extendRows,
  fillValues,
  flipExcept,
  parseByType,
  parseTsv,
  putRange,
  rangeBetween,
  recordsBetween,
  rectOf,
  selectOnly,
  setRows,
  toHtml,
  toTsv,
  toggleRow,
  type CellRange,
  type GridQuerySelection,
  type GridSelection,
  type Positions,
  type Rect,
} from './selection.ts';
import { adoptStyle, onThemeChange, readDensity, THEME_FONT } from './adopt-style.ts';
import { BASE_CSS, FIELD_CSS, MENU_CSS, SURFACE_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { icon, ICON_STYLE, type DrawnIcon, type IconMap } from '@flowact/time-editor/icons';

/** The part of a data Store draft that paste and fill write through. */
export interface GridDraft<R> {
  update(id: Id, patch: (record: R) => R): void;
}

/** A record source that announces changes, such as the data Store. The grid re-derives its rows on each notification. */
export interface GridSource<R> extends RowSource<R> {
  subscribe(listener: () => void): () => void;
  /** Paste, fill, and cell edits write each gesture as one call, so a Store records it as one undo step. Without it the grid is read-only. */
  transact?(write: (draft: GridDraft<R>) => void): unknown;
  /** Ctrl/Cmd+Z outside an editor. */
  undo?(): unknown;
  /** Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y outside an editor. */
  redo?(): unknown;
  /** False for a row that row selection never holds, such as an input row: clicks, Ctrl/Cmd+A, and the header checkbox pass it over. */
  selectable?(id: Id): boolean;
  /** False for a row no editor opens on and no paste or fill writes, such as a loading row. */
  editable?(id: Id): boolean;
}

/** A pasted cell that its column's `parse` rejected; the cell keeps its value. */
export interface CellError {
  readonly row: Id;
  readonly col: string;
  readonly text: string;
  readonly message: string;
}

export interface PasteResult {
  /** Cells written. Cells of columns without `set` are skipped and not counted. */
  readonly written: number;
  readonly errors: readonly CellError[];
}

/** Id of the checkbox column `checkboxSelection` adds. It is in the column state like any column. */
export const SELECT_COLUMN = 'fs-select';
/** Id of the column of handles `rowOrder` adds. It is in the column state like any column. */
export const MOVE_COLUMN = 'fs-move';
/** Id of the column of open buttons `rowDetail` adds. It is in the column state like any column. */
export const DETAIL_COLUMN = 'fs-detail';
/** The columns the grid adds itself: they hold a control and no value, so nothing sorts, copies, edits or exports them. */
const TOOLS: ReadonlySet<string | undefined> = new Set([MOVE_COLUMN, SELECT_COLUMN, DETAIL_COLUMN]);

/**
 * What the grid looks for across its rows. Every whitespace-separated word of `text` must be in some visible
 * searchable column of the row, case ignored, and the text compared is the text on screen, so a date is matched as
 * the locale writes it. The grid draws no search box and binds no key: Ctrl+F is the browser's.
 */
export interface GridSearch {
  readonly text: string;
  /** Default true: rows that do not match are filtered out. False marks and finds the matches without hiding the rest. */
  readonly filter?: boolean;
}

/**
 * How tall each record row is. `'auto'` measures every record row: a row is as tall as the tallest content of its
 * `wrap` columns. A function sizes each record itself, in px, and may answer `'auto'` for a record to have that one
 * measured. `rowHeight` stays the least a row may be, and a height that is not a finite number falls back to it.
 * Group rows, rows that have not arrived, and the header, filter and summary rows always use `rowHeight`.
 */
export type RowHeights<R> = 'auto' | ((record: R) => number | 'auto');

export interface GridFocus {
  /** Index into the derived rows. Header rows count up from the body: -1 is the row right above row 0. The summary row is the row after the last. */
  readonly row: number;
  /** Display column: left-pinned, then unpinned, then right-pinned visible columns. */
  readonly col: number;
  /** Null on a header row and on the summary row. */
  readonly data: Row | null;
}

/** A record's detail area, as `rowDetail` gets it. */
export interface RowDetailContext<R> {
  readonly id: Id;
  readonly record: R;
}

/** Draws into `el` and answers with what follows a change of the record and what takes the content down. */
export type RowDetailFactory<R> = (el: HTMLElement, detail: RowDetailContext<R>) => { update?(detail: RowDetailContext<R>): void; unmount?(): void };

export interface GridOptions<R> {
  readonly source: GridSource<R>;
  /** Initial width and pin come from here unless `columnState` has the column. */
  readonly columns: readonly ColumnDef<R>[];
  /** Toggling a tree or group row replaces `collapsed` or `collapsedGroups`; `setQuery` replaces the whole query. Column filters AND with `filter`; a column sort replaces `sort`. */
  readonly query?: RowQuery<R>;
  /** px, default 32. The header rows use it too, and with `rowHeights` it is the least a record row may be. */
  readonly rowHeight?: number;
  /**
   * Lets column titles break over several lines, with the title row as tall as the tallest of them and never under
   * `rowHeight`. Band rows and the header filter row keep `rowHeight`. Every column title is measured, not only the
   * ones on screen, so the row does not change height as the reader scrolls sideways; that keeps a header cell
   * mounted for every column, which is why it is asked for and not always on.
   */
  readonly headerWrap?: boolean;
  /**
   * A cap to slide the rows with, instead of one of the grid's own. For a view that puts a pane of its own beside
   * the grid and draws the same rows (the Gantt timeline): both panes then place their rows by the one `offset` and
   * agree at every scroll position. The grid alone resizes, reads and moves it; the other pane reads `offset` and
   * `position` and writes `element` to its own scroller. Its `maxExtent` must be `MAX_EXTENT_PX`, the length every
   * browser lays out, which `createScrollCap()` gives.
   */
  readonly rowCap?: ScrollCap;
  /**
   * Lets record rows be taller than `rowHeight` (`setRowHeights`). Without it every row is `rowHeight` tall. Measured
   * rows need at least one column with `wrap`; a row with no wrapping content stays at `rowHeight`. Promised up to
   * 100,000 rows. The Gantt does not take it: its chart draws on a fixed row height.
   */
  readonly rowHeights?: RowHeights<R>;
  /** Accessible name of the grid. */
  readonly label?: string;
  /** Replaces some or all of `DEFAULT_MESSAGES`. Read when the grid is created. */
  readonly messages?: Partial<GridMessages>;
  /**
   * Replaces some of the icons (tree and group toggle `chevron-right`, header `more-vertical`, sort `arrow-up` and
   * `arrow-down`) with SVG path data or markup. Read when the grid is created; other icons follow the preset's icon set.
   */
  readonly icons?: IconMap;
  /** Column id that carries tree indentation and the expand toggle. Default: the first column of `columns`. */
  readonly treeColumn?: string;
  /** Adds a filter row under the column headers. */
  readonly headerFilters?: boolean;
  /**
   * Classes of a row element, several separated by spaces, read on every draw: a record row with its record, a group
   * row with undefined. Not read for a row that has not arrived yet, nor for a pivot. A class colours the row's cells,
   * pinned ones too, with `--fs-grid-cell-bg` and `--fs-grid-cell-fg`, under the selection and range colours.
   */
  readonly rowClass?: (row: Row, record: R | undefined) => string | undefined;
  /**
   * Finds rows by the text they show (`setSearch`). A cell holding one of the words carries `data-found`, and the
   * match `findNext` is on carries `data-found="current"`. Not part of the column state, so a saved view never opens
   * with rows hidden by a search typed long ago. A pivot, and a range-mode server without `QuerySupport.search`,
   * refuse it and say so through `messages.cannotSearch`.
   */
  readonly search?: GridSearch;
  /** A state saved from `onColumnStateChange` or `getColumnState`. */
  readonly columnState?: ColumnState;
  /**
   * A whole view saved from `getView`: it takes the place of `columnState`, of `pivot`, and of the folded and opened
   * rows of `query`. It may come from `JSON.parse`; what does not fit the columns is dropped. A pivot in it needs
   * `pivotEngine`. Read when the grid is created.
   */
  readonly view?: GridView;
  /** Fires after every user change to columns, sort, filters, or groups. */
  readonly onColumnStateChange?: (state: ColumnState) => void;
  readonly onFocusChange?: (focus: GridFocus) => void;
  /** Click, Ctrl/Cmd+click, Shift+click, Shift+Up/Down, and Space select rows. With `cellSelection` on, clicks select cells and rows are picked through the checkbox column and Space. */
  readonly rowSelection?: boolean;
  /** Adds a left-pinned checkbox column (`SELECT_COLUMN`) whose header checkbox selects every row that passes the filters. Turns on `rowSelection`. */
  readonly checkboxSelection?: boolean;
  /**
   * Lets the user put rows in an order that is kept in a field of the record. Adds a left-pinned column of handles
   * (`MOVE_COLUMN`): a drag moves the row, or every selected row when it is one of them, and a press opens a menu with
   * the same moves. Alt+Up and Alt+Down pass the neighboring row; in a tree Alt+Left moves the row out of its parent
   * and Alt+Right into the row above. The grid shows the rows in that order while neither a column nor `query.sort`
   * sorts them, and refuses a move while one does or while the user groups the rows. Not in range mode, where the server orders the rows, nor in a pivot.
   */
  readonly rowOrder?: RowOrder<R>;
  /**
   * Records that stay above or below the rows while those scroll, and where the summary row stands. A pinned record
   * leaves its own place, shows whatever the filters or a shut parent hide, and counts in the totals only when it passes
   * the filters. Range mode and a pivot pin no record and take `totals` alone. Keep the pinned rows fewer than fit the
   * grid's height.
   */
  readonly pinnedRows?: PinnedRows;
  /**
   * Keeps the header of a group, and those of the groups it is in, at the top of the rows while the group scrolls
   * under it. The next group pushes it away. For groups of any kind, the server's too; a tree parent does not stay.
   */
  readonly stickyGroups?: boolean;
  /**
   * Draws an area of the app's own under a record's row, as tall as its content. Adds a left-pinned column of buttons
   * (`DETAIL_COLUMN`) that open and shut it. Called when an open row first comes into view; the area then stays in the
   * page until it shuts, so what the user typed and scrolled in it is there when the row comes back. Not in a pivot,
   * nor on a pinned row. Exports leave it out.
   */
  readonly rowDetail?: RowDetailFactory<R>;
  /**
   * Shows the rows a page at a time: page `page`, from 1, of `size` rows each. A page counts records, or outermost
   * groups and tree roots with everything in them. Sort, filters, groups, totals, the search, the header checkbox and
   * exports work over every page; cell ranges, copy, paste and fill over the one shown. In range mode the grid asks the
   * server for the page's rows only. A new sort, filter, search or grouping by the user goes back to page 1. Not in a pivot.
   */
  readonly page?: GridPage;
  /** The page shown or the number of pages changed, by whatever: `setPage`, a filter, new data. Called once after creation too. */
  readonly onPageChange?: (page: GridPageInfo) => void;
  /** The records whose detail is open. The user's changes come through `onOpenDetailsChange`. */
  readonly openDetails?: readonly Id[];
  readonly onOpenDetailsChange?: (ids: readonly Id[]) => void;
  /** Cell ranges: drag, Shift+click, Shift+arrows, Ctrl/Cmd+click for another range, and a fill handle. */
  readonly cellSelection?: boolean;
  /**
   * What the header checkbox, Ctrl/Cmd+A and `selectAll()` select in range mode. Default 'received': the rows received
   * for the current query, an id list. 'query': the query itself less the rows the user takes out, a
   * `GridQuerySelection`, which the app sends the server. Outside range mode, and without row selection, both select
   * the records past the filters.
   */
  readonly selectAll?: 'received' | 'query';
  /** Controlled selection: the grid shows this and reports gestures through `onSelectionChange` without applying them; call `setSelection` to apply. */
  readonly selection?: GridSelection | GridQuerySelection;
  readonly onSelectionChange?: (selection: GridSelection | GridQuerySelection) => void;
  /**
   * The user asks to open a record: a double click or Ctrl/Cmd+Enter on one of its cells, reported once per gesture
   * with `part: 'row'`. `preventDefault()` on the event stops what the grid itself does with that gesture. Without
   * this option nothing changes.
   */
  readonly onOpen?: (open: OpenInfo<R>) => void;
  /** Fires after every paste with the cells written and the cells `parse` rejected. A paste whose write throws writes nothing and reports `written: 0`. */
  readonly onPaste?: (result: PasteResult) => void;
  /** Cell editors added to or replacing the built-in ones (`EDITORS`), by the name a column gives in `editor`. */
  readonly editors?: Readonly<Record<string, EditorFactory<R>>>;
  /** Fires after every re-derive of the rows: a data, query, column, sort, filter, or collapse change. Not on creation; `getRows` reads the first rows. */
  readonly onRowsChange?: (rows: DerivedRows) => void;
  /** Fires after the grid changes the query itself, when a tree or group row collapses or expands, with the query `setQuery` would take. Sort and filter changes are column state (`onColumnStateChange`). */
  readonly onQueryChange?: (query: RowQuery<R>) => void;
  /**
   * The zone `time` columns show, filter, and write times in. Default: the runtime's zone. A project several people edit
   * should fix it to the project's zone, so everyone sees and writes the same wall clock.
   */
  readonly zone?: string;
  /** The work calendar whose days off a time cell editor notes on the date entered (`@flowact/time-editor`). Display only. Default: none. */
  readonly calendar?: TimeEditorOptions['calendar'];
  /**
   * BCP 47 locale of the date, time, and number cells (`time`, `date`, and `number` columns without a `format`)
   * and of aggregates. Given this, `hourCycle`, or `calendarSystem`, those cells show `Intl` text, and
   * otherwise ISO 8601 text and plain numbers. Changes screen text only: copied, pasted, and exported cells and stored values
   * stay ISO 8601 and plain numbers. Default: the runtime's locale once one of the three is given.
   */
  readonly locale?: string;
  /** 12- or 24-hour time in those cells. Default: the locale's. */
  readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
  /** The `Intl` calendar those cells show dates in, such as `persian` or `japanese`. Default: the locale's. */
  readonly calendarSystem?: string;
  /** Replaces some or all of the time cell editors' texts (`@flowact/time-editor` `DEFAULT_MESSAGES`): zone, notes, errors. */
  readonly timeMessages?: Partial<TimeEditorMessages>;
  /**
   * Adds a date grid to the date and date-and-time cell editors: pass `dateGrid` from `@flowact/time-editor`. The grid
   * shows `locale`, `calendarSystem` and `weekStart`. Default: none, so its code is left out of a bundle that does not import it.
   */
  readonly dateGrid?: TimeEditorOptions['dateGrid'];
  /**
   * Shows the date and time inputs of the cell editors as sections of the suite's own, the same in every browser: pass
   * `segmentedInput` from `@flowact/time-editor`. They follow `locale`, `hourCycle` and `calendarSystem`.
   * Tab moves between the sections and leaves the cell from the last one, Shift+Tab from the first. The header
   * filters keep the browser's inputs. Default: the browser's own inputs, so its code is left out of a bundle that does not import it.
   */
  readonly segmentedInput?: TimeEditorOptions['segmentedInput'];
  /** First day of a row in the cell editors' date grid (`dateGrid`): 0 Sunday to 6 Saturday. Other values throw RangeError. Default: Sunday. */
  readonly weekStart?: number;
  /**
   * Range mode, when the connection's provider has `loadRows`: the grid shows `connection.rows(query)`, the server's
   * rows for the column sort and filters (`zone` dates the date filters), asks for the rows around the view as it
   * scrolls, and shows a busy placeholder row for each row not yet arrived, or its block's error with a retry. The
   * server sorts and filters; the grid never re-sorts or filters its rows. Groups are the server's too: the levels of
   * the column state's `group` that `support.group` takes, and with `query.parent` and `support.tree` a tree. They start
   * closed, and `query.expandedGroups` and `query.expanded` say which are open; a branch is asked for when it opens,
   * for the rows on screen only. The rest of `query` is not used; the summary row shows the window's `totals` once the server sent them. Without `loadRows` (a full load)
   * the grid works on the store as without a connection, except for aggregates: once `connection.aggregates` is
   * defined, group rows and the summary row show the server's values and no aggregate is computed locally (a key the
   * server left out shows empty). `getRows` holds those values. While they are stale (`connection.aggregatesStale`,
   * or the window's `totalsStale`), they carry the `fs-grid-stale` class and `messages.staleAggregates` in their title.
   */
  readonly connection?: Connection<R>;
  /**
   * Range mode: the provider's `support`. A column whose key it leaves out does not sort or filter, and says why; a
   * text filter offers only its operators; a sort takes at most `maxSort` keys, and grouping `group.depth` levels. A saved state loses what the server
   * does not support. Without it nothing sorts or filters in range mode.
   */
  readonly support?: QuerySupport;
  /**
   * Shows the records past the filters as a pivot: one body row per row line, a subtotal line above its children and
   * the total line as the summary row, and grid columns for each column line's `values`, a line's subtotal columns
   * after its children's and the total columns last, under header rows of the column levels. A date level's cells and labels follow the calendar of the grid's `locale` and
   * `calendarSystem`; a date filter on its column gives it every cell of the filter's days, and with `headerFilters`
   * the row header's filter cell holds the date filter of each row date level. A header sorts the lines under each
   * parent, the row header by member with the special members last; the column menu sorts and pins; subtotal rows fold
   * through `query.collapsed`. The column state's `columns` and `sort` then name the pivot's columns: the row header
   * `fs-pivot-rows`, and a value column by the JSON array of its column line's member keys and the value's index.
   * Read-only: no editing, paste, selection, column resize or move; copy takes the focused cell's text. Over 1,000,000
   * cells the grid shows `messages.pivotTooLarge` in place of the table. Checked when the grid is created and by `setColumns`: a level or
   * value that does not fit the columns throws RangeError. Needs `pivotEngine`: without it, creating the grid throws
   * RangeError. With `loadComputed` the server computes it. Without, or when it answers null, the grid computes it
   * from the store, but not while the store lacks records: in range mode, or before a full load arrives, it shows
   * `messages.pivotPartialData` in place of the table (`getPivotRefusal` gives 'partial-data').
   */
  readonly pivot?: GridPivot;
  /**
   * The provider's `loadComputed`, for a pivot the server computes. Asked once
   * the connection is `ready`, and again when the column filters change; the request's fields and aggregate fields are
   * column ids, and `query` holds the column filters. The grid lays out the answer as sent and never computes a cell
   * of it, nor re-sorts its members beyond the header sort. While it is asked `messages.loading` shows and the grid is
   * `aria-busy`; a rejection, or an answer that fails a shape check, shows `messages.pivotFailed`. Once the
   * store changes after the request, `messages.pivotStale` shows over the answer until the next request. Next to
   * either note a `messages.retry` button asks again with the same request.
   */
  readonly loadComputed?: (request: ComputeRequest) => Promise<ComputeResult | null>;
  /**
   * `gridPivot` from this package, which `pivot` needs. Kept apart from `pivot`, which is plain data, so that only a
   * bundle that imports `gridPivot` holds the pivot code.
   */
  readonly pivotEngine?: GridPivotEngine;
}

export interface Grid<R> {
  /** The rows as last derived, in display order: those of the page shown when the grid has `page`. In range mode a row that has not arrived is a hole (undefined). */
  getRows(): DerivedRows;
  getSelection(): GridSelection | GridQuerySelection;
  /**
   * Applies a selection, dropping ids that no longer exist. A `GridQuerySelection` becomes an empty row selection
   * unless the grid is in range mode with `selectAll: 'query'` and its window answers with the same records: its
   * filters, `where`, search and zone must be the window's, while another sort holds the same records and is taken,
   * carrying the query the grid sends now. Does not fire `onSelectionChange`.
   */
  setSelection(selection: GridSelection | GridQuerySelection): void;
  /**
   * Selects what Ctrl/Cmd+A selects and reports it through `onSelectionChange`, like the key (a controlled grid only
   * reports it): with `cellSelection`, one range over every shown record and data column; with row selection, every
   * record past the filters, collapsed ones included, or in range mode the rows received for the current query, or
   * the query itself with `selectAll: 'query'`. Does nothing without a selection mode.
   */
  selectAll(): void;
  /** Keeps the state of columns whose id stays. */
  setColumns(columns: readonly ColumnDef<R>[]): void;
  /** Replaces `rowClass` and draws the rows on screen again. */
  setRowClass(rowClass: GridOptions<R>['rowClass']): void;
  /**
   * Replaces `rowHeights` and lays the rows out again. Undefined puts every row back at `rowHeight`. A function is
   * read for every record, so a wrapper passing a new one on every render re-lays the grid every render.
   */
  setRowHeights(heights: RowHeights<R> | undefined): void;
  /** Pins other rows. See `GridOptions.pinnedRows`. */
  setPinnedRows(pinned: PinnedRows): void;
  /** Opens the details of these records and shuts the others. Does not call `onOpenDetailsChange`. */
  setOpenDetails(ids: readonly Id[]): void;
  /** Shows a page from its top (`GridOptions.page`), or every row again with null. An open cell edit is written first. */
  setPage(page: GridPage | null): void;
  /** The page shown and how many there are, or null without `page`. */
  getPage(): GridPageInfo | null;
  getOpenDetails(): readonly Id[];
  /**
   * Searches, or stops searching with null or an empty text. False when the grid refuses the search and announces
   * `messages.cannotSearch`: a pivot, or a range-mode server that does not take `ServerQuery.search`, or `filter: false`
   * in range mode, where only the server knows which rows match. A search equal to the one running changes nothing, so
   * a wrapper may pass a new object on every render.
   */
  setSearch(search: GridSearch | null): boolean;
  /**
   * Moves to the next match (`step` -1 for the previous), wrapping at the end, and announces where it landed. It
   * scrolls the match into view and makes its first found cell the active cell, but moves DOM focus only when focus is
   * already in the grid, so Enter can be pressed again in the app's search box. A match inside a collapsed tree or
   * group row opens its ancestors and reports the new query through `onQueryChange`. False without a search or a match.
   */
  findNext(step?: 1 | -1): boolean;
  /** Where `findNext` stands, or null while no search is running. */
  getFound(): GridFound | null;
  setQuery(query: RowQuery<R>): void;
  /** Moves the active cell (clamped), scrolls it into view, and focuses it. An open cell edit commits first; focus moves once the value is written. */
  focusCell(row: number, col: number): void;
  getColumnState(): ColumnState;
  /**
   * The view as plain data for `JSON.stringify`: the column state with its groups, sort and filters, the rows folded or
   * open, and the pivot. A new grid given it as `view`, over the same records and columns, shows the same rows. A
   * search and a selection are not part of it.
   */
  getView(): GridView;
  /** Restores a saved state. Does not fire `onColumnStateChange`. */
  setColumnState(state: ColumnState): void;
  pinColumn(id: string, pin: Pin | null): void;
  /**
   * What the grid shows, as a `@flowact/export` sheet for `toCsv(sheet.rows)` or `toXlsx({ sheets: [sheet] })`:
   * a bold header row, every derived row in display order (sort, filter, and collapse applied, scrolled out or not)
   * over the visible columns, and the summary row. Record cells hold the value (the `format` text when the column has
   * one); a date column's ISO value becomes ISO 8601 text for 'csv' and a date or date-time cell for 'xlsx', in the
   * grid's zone. A group row holds its label in the first cell and its outline level; the summary row holds each
   * aggregate as a value. The sheet is named after `label`, freezes the header row and the left-pinned columns, and
   * takes the column widths. Throws in range mode, where the grid holds only the loaded rows.
   *
   * `options.columns` picks the columns, visible or hidden, in its order, each with its own header text and number
   * format; the freeze then covers the leading columns pinned left on screen. `options.style` styles each record cell,
   * such as a fill and a text colour. Group rows keep the label the grid shows. Throws a RangeError for an unknown id.
   *
   * A pivot's sheet is its view: a row per header band, each band of two or more columns merged, the header row, the body
   * lines in display order with their tree level, and the total line. Row header cells hold the labels on screen; value
   * cells hold each aggregate as the summary row does. A pivot refused as too large gives one cell, the refusal. A
   * pivot's sheet takes no options.
   */
  getSheet(format: SheetFormat, options?: SheetOptions<R>): Sheet;
  /**
   * Why a pivot shows a message in place of its table: 'partial-data' when it needs records the store does not hold
   * and the server does not compute it, 'too-large' past 1,000,000 cells. Null otherwise, also while the server's
   * answer loads or after it failed.
   */
  getPivotRefusal(): 'partial-data' | 'too-large' | null;
  /**
   * The pivot shown now as values over time, for `@flowact/chart`'s `kind: 'values'`: a point per date cell of the
   * outermost row level, else of the outermost column level, and a line per member of the other axis's outermost level
   * and its total, times each value. The values are the cells the grid shows, a server's as sent. No points without a
   * pivot on screen (none, refused, the first answer loading, or failed) or a date level outermost. Read it again on
   * `onRowsChange` and after the grid is made, which a new `pivot` does.
   */
  getPivotSeries(): PivotSeries;
  /**
   * The condition that the records behind a pivot cell pass, for the `where` of another grid's column state or a
   * server: the pivot's own filters and the cell's members, ANDed. `row` and `col` as `GridFocus` gives them. A
   * subtotal, a total, and an empty date have theirs; the row header column gives its whole line, and a grand total with
   * nothing filtered an `and` of no conditions. A function in `query.filter` is no data and is not in it. Null without
   * a pivot cell there, and where no filter picks exactly those records, such as a range that starts within a day.
   */
  getPivotFilter(row: number, col: number): FilterNode | null;
  destroy(): void;
}

/** Visible columns in display order with everything placement needs. */
export interface Layout<R> {
  readonly cols: readonly Column<R>[];
  readonly widths: readonly number[];
  /** Display columns [0, left) pin left, [right, cols.length) pin right. */
  readonly left: number;
  readonly right: number;
  readonly leftWidth: number;
  readonly rightWidth: number;
  /** Unpinned columns, offsets from the end of the left-pinned block. */
  readonly center: Axis;
  /** Sticky offset of a pinned column from its own edge. */
  readonly stick: readonly number[];
  /** Display column of the tree column, -1 when hidden. */
  readonly tree: number;
  /** Display column by column id. */
  readonly index: ReadonlyMap<string, number>;
}

function layoutOf<R>(defs: readonly Column<R>[], settings: readonly ColumnSetting[], treeId: string | undefined, view = 0): Layout<R> {
  const byId = new Map(defs.map((d) => [d.id, d]));
  // A pivot's state also names columns its view lacks (their pins and sort wait for the view that shows them).
  const shown = settings.filter((c) => !c.hidden && byId.has(c.id));
  const cols = shown.map((c) => byId.get(c.id) as Column<R>);
  const widths = flexed(cols, shown.map((c) => c.width), view);
  const left = shown.filter((c) => c.pin === 'left').length;
  const right = cols.length - shown.filter((c) => c.pin === 'right').length;
  const stick = widths.map(() => 0);
  let leftWidth = 0;
  for (let d = 0; d < left; d++) {
    stick[d] = leftWidth;
    leftWidth += widths[d] as number;
  }
  let rightWidth = 0;
  for (let d = cols.length - 1; d >= right; d--) {
    stick[d] = rightWidth;
    rightWidth += widths[d] as number;
  }
  const tree = cols.findIndex((c) => c.id === treeId);
  const index = new Map(cols.map((c, d) => [c.id, d]));
  return { cols, widths, left, right, leftWidth, rightWidth, center: measuredAxis(widths.slice(left, right)), stick, tree, index };
}

/** One recycled row element. Cells are keyed by display column, so the focused cell is never repurposed. */
interface Slot {
  readonly el: HTMLElement;
  readonly cells: Map<number, HTMLElement>;
  /** The single full-width cell while the slot shows a group row. */
  group: HTMLElement | null;
  /** Value of the grid's `stamp` when last drawn. */
  stamp: number;
}

/** A cell element's mounted content: the record it shows and the view the column's `mount` returned. */
interface Bound<R> {
  readonly id: Id;
  record: R;
  value: Scalar;
  readonly view: CellView<R>;
}

/** Where focus goes once an edit is written: a row, found again by identity after re-derivation, and a column id. */
type After = { readonly row: Row; readonly col: string } | null;

/** The DOM of an open edit session. The wrapper moves with the edit cell and survives redraws. */
interface Session {
  readonly wrap: HTMLElement;
  readonly control: CellEditor;
  readonly msg: HTMLElement;
  /** The cell's value as last seen, to notice a write from elsewhere. */
  seen: Scalar;
}

// A horizontal wheel step is as long as a vertical one, so columns get the same overscan.
const COLUMN_OVERSCAN = ROW_OVERSCAN_PX;
const INDENT_PX = 16;
/**
 * The tallest a record row may be. Content never reaches it; a height function that answers with a mistake does, and
 * one unbounded row would push the rows under it past the height a browser can lay out.
 */
const MAX_ROW_PX = 100_000;
/**
 * The tree toggle's hit area reaches this far into the inline-start padding or indent, where no other target is: 24 px
 * wide (WCAG 2.5.8) and a full row tall, so it grows with the density's row height while the glyph and indent stay.
 */
const TOGGLE_REACH_PX = 8;
/** What the 6px resize grip grows to under a coarse pointer, and the header padding that makes room for it (WCAG 2.5.8). */
const COARSE_RESIZER_PX = 24;
const DRAG_START_PX = 5;
const RESIZE_STEP_PX = 10;
const NAV: Readonly<Record<string, NavKey>> = {
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
};
/** Keys that move within a row; a group row has one cell, so they do nothing there. */
const ACROSS: ReadonlySet<NavKey> = new Set<NavKey>(['ArrowLeft', 'ArrowRight', 'Home', 'End']);
/** A modifier pressed on its own keeps the keyboard resize mode, so Shift+Arrow reaches it. */
const MODIFIERS: ReadonlySet<string> = new Set(['Shift', 'Control', 'Alt', 'Meta']);
const FILL_ARROWS: Readonly<Record<string, { readonly down: boolean; readonly grow: boolean }>> = {
  ArrowDown: { down: true, grow: true },
  ArrowUp: { down: true, grow: false },
  ArrowRight: { down: false, grow: true },
  ArrowLeft: { down: false, grow: false },
};
/** Alt+arrow on a row, with `rowOrder`. */
const MOVES: Readonly<Record<string, 'up' | 'down' | 'out' | 'in'>> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'out', ArrowRight: 'in' };
/** In a right-to-left grid the horizontal arrows swap, so each key moves the way it points on screen. */
const FLIP: Readonly<Record<string, string>> = { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' };
/** A fill target: down to display row `at`, or right to display column `at`. */
type FillTo = { readonly down: boolean; readonly at: number };
/** A drag this close to an edge of the scrolling area scrolls the grid, faster the further past. */
const EDGE_PX = 32;
const EDGE_MAX_STEP_PX = 24;
const RANGE_LINE = 'var(--fs-grid-focus,var(--fs-ring,#2563eb))';
const STYLE = `
/* overflow-anchor: the grid moves the scroll position itself when a row it measured changed height; the browser's own
   anchoring would move it a second time, by its own rules, and the two would fight. */
.fs-grid{position:relative;overflow:auto;overflow-anchor:none;contain:strict;width:100%;height:100%;box-sizing:border-box;background:var(--fs-grid-bg,var(--fs-bg,#fff));color:var(--fs-grid-fg,var(--fs-fg,#1f2328));${THEME_FONT}}
.fs-grid-row{display:flex;width:var(--fs-grid-w);height:var(--fs-grid-rh)}
.fs-grid-row[hidden]{display:none}
.fs-grid-head{position:sticky;top:0;z-index:3;font-weight:500;color:var(--fs-grid-muted,var(--fs-muted-fg,#6b6b73));background:var(--fs-grid-head-bg,var(--fs-surface-1,#f4f4f5))}
.fs-grid-head+.fs-grid-head{top:var(--fs-grid-rh)}
.fs-grid-foot{position:sticky;bottom:0;z-index:3;font-weight:600;background:var(--fs-grid-head-bg,var(--fs-surface-1,#f4f4f5))}
.fs-grid-foot::before{content:'';position:absolute;inset:0;box-shadow:var(--fs-shadow-1,0 1px 3px #0000001f);transform:scaleY(-1);pointer-events:none}
.fs-grid-foot>.fs-grid-cell{display:flex;border-top:var(--fs-border-width,1px) solid var(--fs-border-strong,#a1a1aa)}
.fs-grid-total{font-weight:600;color:inherit}
.fs-grid-total>.fs-grid-cell{display:flex}
:is(.fs-grid-foot,.fs-grid-total) span{flex:none;max-width:100%;overflow:hidden;text-overflow:ellipsis}
:is(.fs-grid-foot,.fs-grid-total) .fs-grid-aggfn{flex:0 1 auto;white-space:pre}
.fs-grid-stale>.fs-grid-cell,.fs-grid-group.fs-grid-stale{font-style:italic}
.fs-grid-body{position:relative;display:flex;flex-direction:column;justify-content:space-between;width:var(--fs-grid-w)}
:is(.fs-grid-body,.fs-grid-pins,.fs-grid-stuck)>.fs-grid-row{position:absolute;inset-inline-start:0}
/* The pinned rows, in the flow at the two ends of the body, so they stick to the scrollport's while rows pass behind. */
.fs-grid-pins{position:sticky;flex:none;z-index:2;background:var(--fs-grid-bg,var(--fs-bg,#fff));box-shadow:0 0 0 1px var(--fs-border-strong,#a1a1aa)}
.fs-grid-pins[hidden]{display:block;visibility:hidden}
.fs-grid-pins>.fs-grid-row{background:inherit}
/* The headers of the groups now scrolled through, drawn over the rows, under the pinned ones. */
.fs-grid-stuck{position:absolute;top:100%;inset-inline-start:0;z-index:-1;visibility:visible}
.fs-grid-cell{box-sizing:border-box;flex:none;height:100%;padding:0 8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;line-height:calc(var(--fs-grid-rh) - 1px);border-bottom:1px solid var(--fs-grid-line,var(--fs-border,#e4e4e7));text-align:left}
.fs-grid[dir=rtl] .fs-grid-cell{text-align:right}
.fs-grid-text{display:block;overflow:hidden;text-overflow:ellipsis}
/* A wrapping cell lays its text out over several lines in a text box of its own, and that box's height is what a
   measured row is as tall as. The padding centres a single line in a row of the plain height, as the one-line
   line-height centres the other cells. A row that stays at the plain height clips what does not fit, as before. */
.fs-grid-cell[data-wrap]{line-height:var(--fs-grid-wrap-leading,1.4);white-space:normal}
.fs-grid-cell[data-wrap]>.fs-grid-text{box-sizing:border-box;padding-block:max(0px,calc((var(--fs-grid-rh) - 1px - var(--fs-grid-wrap-leading,1.4) * 1em) / 2));overflow-wrap:break-word;text-overflow:clip}
.fs-grid-tree{display:flex}
.fs-grid-tree>.fs-grid-text{flex:1 1 0;min-width:0}
.fs-grid-cell:not([data-pin]){position:absolute;top:0}
/* Body cells read the class hooks' colours. Before the rules below, which carry them in their own fallbacks, and under the selection and range backgrounds. */
:where(.fs-grid-body,.fs-grid-pins,.fs-grid-stuck)>.fs-grid-row>.fs-grid-cell{background:var(--fs-grid-cell-bg,transparent);color:var(--fs-grid-cell-fg,inherit)}
.fs-grid-cell[data-pin]{position:sticky;z-index:1;background:var(--fs-grid-cell-bg,var(--fs-grid-bg,var(--fs-bg,#fff)))}
.fs-grid-head .fs-grid-cell[data-pin],.fs-grid-foot .fs-grid-cell[data-pin]{background:var(--fs-grid-head-bg,var(--fs-surface-1,#f4f4f5))}
/* -webkit-user-select next to user-select: Safari reads the unprefixed property only from 27.3, and before it a slow
   drag on a header or over cells selects the text and raises the callout menu. */
.fs-grid-head .fs-grid-cell{display:flex;align-items:center;gap:4px;-webkit-user-select:none;user-select:none}
.fs-grid-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
/* A wrapping title lays its text out over several lines in the label box, and that box's height is what the title
   row is measured by, the same way a wrapping cell's text box measures a row. The row takes the measured height
   from the head-h variable, so the rows sticking under it and the body stack on an exact number. */
.fs-grid-head[data-wrap]{height:var(--fs-grid-head-h,var(--fs-grid-rh))}
.fs-grid-head[data-wrap] .fs-grid-cell{line-height:var(--fs-grid-wrap-leading,1.4)}
.fs-grid-head[data-wrap] .fs-grid-label{white-space:normal;overflow-wrap:break-word;text-overflow:clip;padding-block:max(0px,calc((var(--fs-grid-rh) - 1px - var(--fs-grid-wrap-leading,1.4) * 1em) / 2))}
.fs-grid-sort{display:inline-flex;flex:none;align-items:center;gap:1px;color:var(--fs-grid-fg,var(--fs-fg,#1f2328));font-size:calc(11px * var(--fs-text-scale,1));font-variant-numeric:tabular-nums}
.fs-grid-sort:not([data-dir]),.fs-grid-sort:not([data-dir=asc])>[data-fs-icon=arrow-up],.fs-grid-sort:not([data-dir=desc])>[data-fs-icon=arrow-down]{display:none}
.fs-grid-sort>.fs-icon{width:14px;height:14px}
.fs-grid .fs-grid-menu,.fs-grid-retry{box-sizing:border-box}
.fs-grid .fs-grid-menu{--_h:min(var(--fs-control-xs),calc(var(--fs-grid-rh) - 6px),24px);color:var(--fs-grid-muted,var(--fs-muted-fg,#6b6b73))}
.fs-grid .fs-grid-menu:is(:hover,[aria-expanded=true]){color:var(--fs-grid-fg,var(--fs-fg,#1f2328))}
.fs-grid-menu>.fs-icon{width:14px;height:14px}
/* touch-action none: a finger that lands on the grip resizes the column; without it the browser takes the gesture for
   a pan as soon as the finger moves and the resize is cancelled before it starts. */
.fs-grid-resizer{position:absolute;top:0;inset-inline-end:0;width:6px;height:100%;cursor:col-resize;touch-action:none}
.fs-grid-cell[data-drop=before]{box-shadow:inset 3px 0 0 var(--fs-grid-focus,var(--fs-ring,#2563eb))}
.fs-grid-cell[data-drop=after],.fs-grid-cell[data-resizing],.fs-grid[dir=rtl] .fs-grid-cell[data-drop=before]{box-shadow:inset -3px 0 0 var(--fs-grid-focus,var(--fs-ring,#2563eb))}
.fs-grid[dir=rtl] .fs-grid-cell[data-drop=after],.fs-grid[dir=rtl] .fs-grid-cell[data-resizing]{box-shadow:inset 3px 0 0 var(--fs-grid-focus,var(--fs-ring,#2563eb))}
.fs-grid-fcell{container-type:inline-size;padding:0 4px}
.fs-grid-cell.fs-grid-group{width:var(--fs-grid-vw);font-weight:600;background:var(--fs-grid-cell-bg,var(--fs-grid-group-bg,var(--fs-surface-1,#fafafa)))}
.fs-grid-cell:focus{outline:var(--fs-focus-width,2px) solid var(--fs-grid-focus,var(--fs-ring,#2563eb));outline-offset:calc(-1 * var(--fs-focus-width,2px))}
.fs-grid-toggle{position:relative;display:inline-flex;flex:none;align-items:center;justify-content:center;width:${INDENT_PX}px;cursor:pointer}
.fs-grid-toggle[data-leaf]>.fs-icon{display:none}
.fs-grid-toggle::before{content:'';position:absolute;inset-block:0;inset-inline:-${TOGGLE_REACH_PX}px 0}
.fs-grid:not([role=treegrid]) .fs-grid-toggle{display:none}
.fs-grid-pop:not(:popover-open){display:none}
.fs-grid-pop.fs-pop{inset:auto;box-sizing:border-box;width:auto;min-width:200px;max-width:320px;max-height:320px;margin:0;overflow:auto;font:inherit;${THEME_FONT}}
.fs-grid-pop .fs-item{box-sizing:border-box;flex:none;width:100%;margin:0;border:0;background:none;font:inherit;font-size:var(--fs-control-font-size);text-align:start;cursor:pointer;outline:none}
.fs-grid-pop .fs-item input{flex:none;width:16px;height:16px;margin:0;accent-color:var(--fs-primary)}
.fs-grid[aria-multiselectable] .fs-grid-body{-webkit-user-select:none;user-select:none}
.fs-grid-row[aria-selected=true]>.fs-grid-cell{background:var(--fs-grid-row-sel-bg,var(--fs-selection,#eef3fe));color:var(--fs-on-selection);box-shadow:inset 0 var(--fs-selection-outline,0px) 0 var(--fs-selection-line,transparent),inset 0 calc(-1 * var(--fs-selection-outline,0px)) 0 var(--fs-selection-line,transparent)}
.fs-grid-row[aria-selected=true]>.fs-grid-cell:first-child{box-shadow:inset var(--fs-selection-bar,0px) 0 0 var(--fs-selection-line,transparent),inset 0 var(--fs-selection-outline,0px) 0 var(--fs-selection-line,transparent),inset 0 calc(-1 * var(--fs-selection-outline,0px)) 0 var(--fs-selection-line,transparent)}
.fs-grid[dir=rtl] .fs-grid-row[aria-selected=true]>.fs-grid-cell:first-child{box-shadow:inset calc(-1 * var(--fs-selection-bar,0px)) 0 0 var(--fs-selection-line,transparent),inset 0 var(--fs-selection-outline,0px) 0 var(--fs-selection-line,transparent),inset 0 calc(-1 * var(--fs-selection-outline,0px)) 0 var(--fs-selection-line,transparent)}
.fs-grid-cell[data-numeric]{font-variant-numeric:var(--fs-numeric)}
.fs-grid-editor>:is(input:not([type=checkbox]),select,textarea){padding:0 8px;border:var(--fs-field-border-width,1px) solid var(--fs-field-focus-border,var(--fs-ring,#2563eb));border-radius:var(--fs-radius-field,4px);background:var(--fs-field-bg,var(--fs-input,Field));color:var(--fs-fg,FieldText);box-shadow:var(--fs-field-focus,none);font-variant-numeric:tabular-nums;outline:none}
.fs-grid-editor>textarea{padding-block:6px}
.fs-grid-row>.fs-grid-cell[data-range]{background:var(--fs-grid-range-bg,var(--fs-selection,#dde7fd))}
.fs-grid-check{margin:0;pointer-events:none;accent-color:var(--fs-primary)}
.fs-grid-grip{display:flex;align-items:center;justify-content:center;height:100%;margin-inline:-8px;color:var(--fs-grid-muted,var(--fs-muted-fg,#6b6b73));cursor:grab;touch-action:none;-webkit-user-select:none;user-select:none}
.fs-grid-grip[hidden]{display:none}
.fs-grid[data-moving],.fs-grid[data-moving] .fs-grid-grip{cursor:grabbing}
/* A row's detail: its own row under the record's, as wide as what the reader sees, whatever the columns scroll to. */
.fs-grid-detail{position:absolute;inset-inline-start:0;width:var(--fs-grid-w)}
.fs-grid-cell[data-merge-next]{border-bottom-color:transparent}
/* Unseen, not gone: a reader still finds the value in every cell. */
.fs-grid-cell[data-merge-under]:not(:focus,[data-found],[data-editing]){color:transparent}
.fs-grid-cell[data-merge-under]:not(:focus,[data-found],[data-editing])>:not(.fs-grid-fill){opacity:0}
.fs-grid-dcell{position:sticky;inset-inline-start:0;box-sizing:border-box;width:var(--fs-grid-vw);border-bottom:1px solid var(--fs-grid-line,var(--fs-border,#e4e4e7));outline-offset:-2px}
.fs-grid-dcell:focus-visible{outline:2px solid var(--fs-grid-focus,var(--fs-ring,#2563eb))}
.fs-grid-open{display:flex;align-items:center;justify-content:center;height:100%;margin-inline:-8px;cursor:pointer}
.fs-grid-open>svg{transition:none}
.fs-grid-open[aria-expanded=true]>svg{transform:rotate(90deg)}
.fs-grid[dir=rtl] .fs-grid-open[aria-expanded=false]>svg{transform:rotate(180deg)}
/* Where a dragged row lands: a line at the edge it goes to, or a frame around the row it goes into. */
.fs-grid-row[data-row-drop]::after{content:'';position:absolute;inset:0;z-index:2;pointer-events:none;border:0 solid var(--fs-grid-focus,var(--fs-ring,#2563eb))}
.fs-grid-row[data-row-drop=before]::after{border-top-width:2px}
.fs-grid-row[data-row-drop=after]::after{border-bottom-width:2px}
.fs-grid-row[data-row-drop=into]::after{border-width:2px}
.fs-grid-row[data-row-drop=refused]::after{border:2px dashed var(--fs-grid-error,var(--fs-danger,#b91c1c))}
.fs-grid-fill{position:absolute;inset-inline-end:0;bottom:0;width:7px;height:7px;background:var(--fs-grid-focus,var(--fs-ring,#2563eb));cursor:crosshair}
.fs-grid-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.fs-grid-cell[data-editing]{overflow:visible;z-index:2}
.fs-grid-editor{position:absolute;inset-inline-start:0;top:0;min-width:100%;min-height:100%;display:flex;flex-direction:column;align-items:stretch;background:var(--fs-grid-bg,var(--fs-bg,#fff));line-height:normal;white-space:normal;text-align:start;font-weight:400;outline:none}
.fs-grid-editor>.fs-time-editor{--fs-control-md:var(--fs-grid-rh);display:flex;flex-direction:column;align-items:stretch;gap:0}
.fs-grid-editor>.fs-time-editor>.fs-field{width:100%}
.fs-grid-editor>.fs-time-editor>span:not(:empty){padding:2px 8px;border:1px solid var(--fs-grid-line,var(--fs-border,#e4e4e7));background:var(--fs-grid-bg,var(--fs-bg,#fff));font-size:calc(12px * var(--fs-text-scale,1))}
.fs-grid-editor>input,.fs-grid-editor>select{box-sizing:border-box;height:var(--fs-grid-rh);margin:0;font:inherit}
.fs-grid-editor>input[type=checkbox]{align-self:center;height:auto;margin:auto;accent-color:var(--fs-primary)}
.fs-grid-editor>textarea{box-sizing:border-box;min-width:240px;height:calc(var(--fs-grid-rh) * 3);margin:0;font:inherit;resize:none}
.fs-grid-editor>[aria-invalid=true]{border-color:var(--fs-grid-error,var(--fs-danger,#b91c1c));box-shadow:var(--fs-field-invalid,none)}
.fs-grid-edit-msg{margin-top:4px;padding:6px 8px;border:1px solid var(--fs-grid-error,var(--fs-danger,#b91c1c));border-radius:var(--fs-radius-field,4px);background:var(--fs-pop-bg,var(--fs-grid-bg,var(--fs-bg,#fff)));box-shadow:var(--fs-elev-popover,none);color:color-mix(in oklab,var(--fs-grid-error,var(--fs-danger,#b91c1c)) 72%,var(--fs-fg,#1f2328));font-size:calc(12px * var(--fs-text-scale,1));line-height:1.35}
.fs-grid-edit-msg[data-pending]{border-color:var(--fs-grid-line,var(--fs-border,#e4e4e7));color:inherit}
.fs-grid-row[aria-busy=true]>.fs-grid-group,.fs-grid-why{font-weight:400;color:var(--fs-grid-muted,var(--fs-muted-fg,#6b6b73))}
.fs-grid-retry{margin-inline-start:8px}
/* After the selection and the range, which share this specificity: a user looking for a word sees it inside a selection too. */
.fs-grid-body .fs-grid-cell[data-found]{background:var(--fs-grid-found-bg,var(--fs-warning-subtle,#ffefdb));color:var(--fs-grid-found-fg,var(--fs-on-warning-subtle,#865900))}
.fs-grid-body .fs-grid-cell[data-found=current]{box-shadow:inset 0 0 0 var(--fs-focus-width,2px) currentColor}
.fs-grid-cell.fs-grid-band{overflow:clip;border-inline-start:1px solid var(--fs-grid-line,var(--fs-border,#e4e4e7))}
.fs-grid-band>span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.fs-grid-band:not([data-pin])>span{position:sticky;left:var(--fs-grid-lw)}
.fs-grid[dir=rtl] .fs-grid-band:not([data-pin])>span{left:auto;right:var(--fs-grid-lw)}
.fs-grid-refused{padding:8px}
/* A finger. Text under 16px makes iOS Safari zoom the page in when a field takes focus and never zoom back out, so
   every field the grid owns is at least that big. The resize grip, 6px for a mouse, grows to the 24px a fingertip
   needs, and the header's end padding grows with it so the grip covers no part of the column menu button: the cell
   clips what hangs outside it, so the grip cannot straddle the column edge instead. */
@media (pointer:coarse){.fs-grid :is(input,select,textarea),.fs-grid-pop :is(input,select,textarea){font-size:max(16px,1em)}
.fs-grid-head .fs-grid-cell{padding-inline-end:${COARSE_RESIZER_PX}px}
.fs-grid-resizer{width:${COARSE_RESIZER_PX}px}}
@media (forced-colors:active){.fs-grid-row[aria-selected=true]>.fs-grid-cell{forced-color-adjust:none;background:Highlight;color:HighlightText}
.fs-grid-body .fs-grid-cell[data-found]{forced-color-adjust:none;background:Mark;color:MarkText}}
`;
/**
 * The grid's rules after the primitives they fit, and the default tokens on the document, so a page without a theme
 * shows the `clean` look. The icon rules go before `BASE_CSS`, whose icon size and stroke win.
 */
function adoptGridStyle(container: HTMLElement): void {
  adoptStyle(container.ownerDocument.documentElement, TOKENS_CSS);
  for (const css of [ICON_STYLE, BASE_CSS, FIELD_CSS, MENU_CSS, SURFACE_CSS, FILTER_STYLE, STYLE]) adoptStyle(container, css);
}
// Limit: every sticky pinned cell is its own composited layer (104 on the demo page). The 4x CPU
// scroll gate passes, with occasional 33 to 50 ms frames that do no page work. One sticky block per
// row and side would halve the layers if a page with more pinned columns starts failing the gate.

/**
 * Sets `el`'s text, reusing its one text node. Assigning textContent replaces the node even when the
 * text is the same, and a horizontal scroll redraws every mounted row, so each cell would be laid out
 * and painted again.
 */
const setText = (el: Node, s: string): void => {
  const t = el.firstChild;
  if (t?.nodeType === 3 && t === el.lastChild) {
    if ((t as Text).data !== s) (t as Text).data = s;
  } else if (s || t) el.textContent = s;
};
/**
 * True when `el` is part of the widget drawn in `root`: inside it, answered by `owns`, or inside an element that a
 * control of the widget names with `aria-controls` or `aria-owns`, such as a list a UI kit draws under the body. The
 * names are followed again from there, so a popup opened from a popup counts too. The body itself is nowhere. An id
 * is only a name inside one tree, so the names are looked up in the widget's own root; a popup a kit draws outside
 * that root answers through `owns`.
 */
function partOf(root: Element, el: Element | null, owns?: (el: Element) => boolean, seen = new Set<Element>()): boolean {
  const scope = root.getRootNode() as Document | ShadowRoot;
  if (!el || el === root.ownerDocument.body) return false;
  if (root.contains(el) || owns?.(el)) return true;
  for (let p: Element | null = el; p; p = p.parentElement) {
    if (!p.id) continue;
    const id = CSS.escape(p.id);
    for (const by of scope.querySelectorAll(`[aria-controls~="${id}"],[aria-owns~="${id}"]`)) {
      // A name from inside the popup itself would walk back out of it and never reach the widget.
      if (seen.has(by) || p.contains(by)) continue;
      seen.add(by);
      if (partOf(root, by, owns, seen)) return true;
    }
  }
  return false;
}

const sameRow = (a: Row | undefined, b: Row | undefined): boolean =>
  a === b || (a?.kind === 'record' && b?.kind === 'record' && a.id === b.id) || (a?.kind === 'group' && b?.kind === 'group' && a.key === b.key);
const byText = (a: Scalar, b: Scalar): number => text(a).localeCompare(text(b), undefined, { numeric: true });

function flip<T>(set: ReadonlySet<T> | undefined, value: T): ReadonlySet<T> {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

/** Keeps `cells` equal to `want` (ascending display columns) in DOM order, inserting new cells without moving existing ones. */
function syncCells(row: HTMLElement, cells: Map<number, HTMLElement>, want: readonly number[], make: (d: number) => HTMLElement, drop?: (c: HTMLElement) => void): void {
  const keep = new Set(want);
  for (const [d, c] of cells) {
    if (keep.has(d)) continue;
    drop?.(c);
    c.remove();
    cells.delete(d);
  }
  let prev: HTMLElement | null = null;
  for (const d of want) {
    let c = cells.get(d);
    if (!c) {
      c = make(d);
      cells.set(d, c);
      if (prev) prev.after(c);
      else row.prepend(c);
    }
    prev = c;
  }
}

const TEXT_OPS: ReadonlySet<FilterSupport> = new Set(['contains', 'equals', 'startsWith']);
const INDEX = /^(?:0|[1-9]\d*)$/;

/** An array of `length()` rows that reads each through `at`, undefined being a hole. */
const lazyRows = (length: () => number, at: (i: number) => Row | undefined): readonly Row[] =>
  new Proxy<Row[]>([], {
    get: (t, k, r) => (k === 'length' ? length() : typeof k === 'string' && INDEX.test(k) ? at(Number(k)) : Reflect.get(t, k, r)),
    has: (t, k) => (typeof k === 'string' && INDEX.test(k) ? at(Number(k)) !== undefined : Reflect.has(t, k)),
  });

/**
 * A range window's rows as `DerivedRows.rows` reads them. The array reads through to the window, so a block arriving
 * costs nothing beyond the rows drawn: copying 100,000 ids on every block would. A row not arrived, or whose record
 * the store no longer has, is a hole.
 */
function windowRows(win: RowWindow, has: (id: Id) => boolean): Pick<DerivedRows, 'rows' | 'indexOf'> {
  /** Where each id was last read. Rows stay where they landed, so this is where it still is unless a row above left. */
  const seen = new Map<Id, number>();
  const idAt = (i: number): Id | undefined => {
    const id = win.id(i);
    return id !== undefined && has(id) ? id : undefined;
  };
  const rowAt = (i: number): Row | undefined => {
    const id = idAt(i);
    if (id === undefined) return undefined;
    seen.set(id, i);
    return { kind: 'record', id, group: null, level: 0, hasChildren: false, expanded: false, context: false };
  };
  return {
    rows: lazyRows(() => win.length, rowAt),
    indexOf(id) {
      const at = seen.get(id);
      if (at !== undefined && idAt(at) === id) return at;
      for (let i = 0; i < win.length; i++) {
        if (idAt(i) !== id) continue;
        seen.set(id, i);
        return i;
      }
      return -1;
    },
  };
}

/** A page as the grid keeps it. A saved view can hold anything, so a page that is no number is the first. */
const pageOf = (page: GridPage | null): GridPage | null => {
  if (!page) return null;
  if (!Number.isInteger(page.size) || page.size < 1) throw new RangeError(`page.size must be a whole number above 0, got ${page.size}`);
  return { page: Math.max(1, Math.floor(page.page) || 1), size: page.size };
};

/** Why a pivot shows a message in place of its table. */
type PivotRefused = 'partial-data' | 'too-large' | 'loading' | 'failed';

export function createGrid<R>(container: HTMLElement, options: GridOptions<R>): Grid<R> {
  const { connection, support, loadComputed, view } = options;
  const pivot = view ? pivotOf(view, options) : options.pivot;
  /** Defined in range mode only: opens the server window of a query. A pivot opens none. */
  const open = pivot ? undefined : connection?.rows?.bind(connection);
  const engine = options.pivotEngine as unknown as typeof pivotPlan | undefined;
  if (pivot && !engine) throw new RangeError('pivot needs pivotEngine: pass gridPivot from @flowact/grid');
  /** A pivot's lines by id. The pivot grid's rows are its lines, read through `source` like records. */
  let lines = new Map<Id, PivotLine>();
  // A pivot's records are its lines. The grid hands a record only to its columns, a pivot's own, which read lines; so
  // a pivot's lines and columns are cast to R here, in `layoutNow`, and for the summary row.
  const source: GridSource<R> = pivot
    ? ({
        ids: () => [...lines.keys()],
        get: (id: Id) => lines.get(id),
        subscribe: (listener: () => void) =>
          options.source.subscribe(() => {
            if (asked?.requested) asked.stale = true;
            listener();
          }),
      } as unknown as GridSource<R>)
    : options.source;
  /** Row height: the option, else 32 px times the theme density. A theme change re-reads the density. */
  const rowHeightOf = (): number => options.rowHeight ?? Math.round(32 * readDensity(container));
  let rh = rowHeightOf();
  /** Header band rows above the column headers: a pivot's column levels, else the levels the columns' `headerBands` ask for. */
  let bands = pivot?.columns.length ?? 0;
  /** Header rows above the body: the band rows, the column headers, then the filter row when shown. */
  let top = bands + (options.headerFilters ? 2 : 1);
  /** The column header row. Focus stays at or below it: the bands above take none, so it does not move with them. */
  let HEAD = -(options.headerFilters ? 2 : 1);
  const doc = container.ownerDocument;
  adoptGridStyle(container);

  const msgs: Required<GridMessages> = { ...DEFAULT_MESSAGES, ...options.messages };
  const rowSel = !pivot && (options.rowSelection === true || options.checkboxSelection === true);
  const cellSel = !pivot && options.cellSelection === true;
  /** Select all means the query itself: the app asked for it and the server pages the rows. */
  const allQuery = rowSel && open !== undefined && options.selectAll === 'query';
  const controlled = options.selection !== undefined;
  const selectDef: Column<R> = { id: SELECT_COLUMN, header: msgs.selectColumn, value: () => null, width: 40, minWidth: 40, pin: 'left', align: 'center', sortable: false, filterable: false, searchable: false };
  // In range mode the order of the rows is the server's.
  const rowOrder = pivot || open ? undefined : options.rowOrder;
  const ranking = rowOrder && rankingOf(rowOrder);
  const rowDetail = pivot ? undefined : options.rowDetail;
  const tools: readonly Column<R>[] = [
    ...(ranking ? [{ ...selectDef, id: MOVE_COLUMN, header: msgs.moveColumn, width: 32, minWidth: 32 }] : []),
    ...(options.checkboxSelection && !pivot ? [selectDef] : []),
    ...(rowDetail ? [{ ...selectDef, id: DETAIL_COLUMN, header: msgs.detailColumn, width: 32, minWidth: 32 }] : []),
  ];
  const zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { dateGrid, locale, hourCycle, calendarSystem, weekStart } = options;
  if (weekStart !== undefined && (!Number.isInteger(weekStart) || weekStart < 0 || weekStart > 6)) throw new RangeError(`weekStart must be 0..6: ${weekStart}`);
  const dates = dateGrid && { dateGrid, zone, calendar: options.calendar, messages: { ...TIME_MESSAGES, ...options.timeMessages }, locale, calendarSystem, weekStart };
  const loc = options.locale !== undefined || options.hourCycle !== undefined || options.calendarSystem !== undefined ? localText(options) : undefined;
  /** What a paste reads besides the plain forms: the number and day text of the grid's locale, the runtime's without one. */
  const read = localRead(options);
  /** Range mode: the filter kinds and text operators the server applies to the key. */
  const served = (id: string): readonly FilterSupport[] => (support && Object.hasOwn(support.filter, id) ? support.filter[id] : undefined) ?? [];
  const servedFilter = (id: string, f: ColumnFilter): boolean => served(id).includes(f.kind === 'text' ? f.op : f.kind);
  const servedGroup = (id: string, unit: BucketUnit | undefined): boolean => {
    const keys = support?.group?.keys;
    return keys !== undefined && Object.hasOwn(keys, id) && keys[id]!.includes(unit ?? 'value');
  };
  /** Range mode: a column the server cannot sort or filter by does neither, and keeps why in `unserved`. */
  const serve = (c: Column<R>): Column<R> => {
    if (!open) return c;
    const type = c.type ?? 'text';
    const sort = c.sortable !== false && (c.compare !== undefined || !support?.sort.includes(c.id));
    const filter = c.filterable !== false && !served(c.id).some((k) => (type === 'text' ? TEXT_OPS.has(k) : k === type));
    return sort || filter ? { ...c, ...(sort && { sortable: false }), ...(filter && { filterable: false }), unserved: { sort, filter } } : c;
  };
  /**
   * Text widths in the grid's font, by canvas, read when called (a theme sets the font): `text` at a weight, and
   * `header`, what a header cell needs to show its label whole (label, padding, the gap, the menu button). Null
   * without a 2D canvas. Limit: canvas widths with no tabular-nums, so callers add a few px slack.
   */
  const measurer = (): { readonly text: (s: string, weight: number) => number; readonly header: (label: string) => number } | null => {
    const ctx = doc.createElement('canvas').getContext('2d');
    const cs = doc.defaultView?.getComputedStyle(container);
    if (!ctx || !cs) return null;
    const size = parseFloat(cs.fontSize) * (parseFloat(cs.getPropertyValue('--fs-text-scale')) || 1);
    const family = cs.getPropertyValue('--fs-font').trim() || cs.fontFamily;
    ctx.letterSpacing = `${(parseFloat(cs.getPropertyValue('--fs-letter-spacing')) || 0) * size}px`;
    const measure = (s: string, weight: number): number => {
      ctx.font = `${weight} ${size}px ${family}`;
      return ctx.measureText(s).width;
    };
    // The menu button: an xs icon button, at most the row less 6 px and 24 px (the target size floor, so a touch theme's
    // larger xs control does not cut a fixed-width column's name).
    const menu = Math.min(parseFloat(cs.getPropertyValue('--fs-control-xs')) || 24, rowHeightOf() - 6, 24);
    return { text: measure, header: (label) => Math.ceil(measure(label, 600) + 16 + 4 + menu) + 4 };
  };
  /**
   * The initial width of a column without `width`: normalizeState's default (160 px for a timed `time` column, else
   * 120), widened to what its header needs (up to 320 px) so a monospace or larger theme font does not start with cut
   * headers. Set here because the resolved columns normalizeState gets no longer carry `time`.
   */
  const fitWidths = (cols: readonly Column<R>[], given: readonly ColumnDef<R>[]): readonly Column<R>[] => {
    const m = pivot || cols.every((c) => c.width !== undefined) ? null : measurer();
    return cols.map((c, i) => {
      if (c.width !== undefined) return c;
      const time = given[i]?.time;
      const width = Math.max(time && time.dateOnly !== true ? 160 : 120, m ? Math.min(320, m.header(c.header)) : 0);
      return width > 120 ? { ...c, width } : c;
    });
  };
  const withSelect = (cols: readonly ColumnDef<R>[]): readonly Column<R>[] => {
    const resolved = fitWidths(cols.map((c) => serve(resolveColumn(c, zone, msgs, loc, options.timeMessages?.units))), cols);
    return tools.length ? [...tools, ...resolved.filter((c) => !TOOLS.has(c.id))] : resolved;
  };
  /**
   * Range mode: the last `normalize` was given a filter tree and kept none of it, for a reason other than every
   * condition being empty. `setColumnState` then says so. A column the server cannot filter by is `filterable: false`
   * here, so the state rule drops such a tree before `refuseWhere` sees it; both ways count.
   */
  let whereRefused = false;
  /**
   * The state with only known columns, and in range mode only the sort keys and filter operators the server takes, and
   * a filter tree only when the server declares the whole of it. A pivot's sort and settings name its view's columns:
   * `next` waits in `wanted` for the view its filters make.
   */
  const normalize = (next?: ColumnState): ColumnState => {
    if (pivot) {
      wanted = next;
      if (pview) return pview.settle(next);
      const s = normalizeState(defs, next);
      return { columns: [], sort: [], filters: s.filters, ...(s.where && { where: s.where }), ...(s.group && { group: s.group }) };
    }
    const s = normalizeState(defs, next);
    if (!open) return s;
    const sort = s.sort.slice(0, support?.maxSort ?? 0);
    const filters = Object.fromEntries(Object.entries(s.filters).filter(([id, f]) => servedFilter(id, f)));
    const { group: levels, ...ungrouped } = s;
    const group = levels?.filter((g) => servedGroup(g.col, g.unit)).slice(0, support?.group?.depth ?? 0);
    const kept = { ...ungrouped, ...(group?.length && { group }) };
    const declined = s.where !== undefined && refuseWhere(s.where, support) !== null;
    whereRefused = declined || whereRefusal(defs, next) === 'refused';
    if (!declined) return { ...kept, sort, filters };
    const { where, ...rest } = kept;
    return { ...rest, sort, filters };
  };

  let defs = withSelect(options.columns);
  const planOf = (columns: readonly ColumnDef<R>[]) => (pivot && engine ? engine(pivot, columns, { zone, msgs, text: options, loc, units: options.timeMessages?.units, header: measurer()?.header }) : null);
  let plan = planOf(options.columns);
  /** The pivot as last laid out, and the key of the columns `lay` holds. */
  let pview: PivotView | null = null;
  let laid = '';
  /** The column state given since the pivot's last view, settled on the next view. */
  let wanted: ColumnState | undefined;
  /** The pivot's bands over its columns as `lay` shows them. */
  let placed: readonly (readonly PivotBand[])[] = [];
  let refused: PivotRefused | null = null;
  /** The latest view laid out from a server's answer, whose records the store may not hold. */
  let sentView: PivotView | undefined;
  /** The server pivot of the current request. `result` null: the server declined. `stale`: the store changed after `requested`. */
  let asked: { readonly key: string; readonly stop: AbortController; requested: boolean; stale: boolean; answer?: { readonly result: ComputeResult | null } | { readonly error: unknown } } | null = null;
  let state = normalize(view ? view.state : options.columnState);
  let query: RowQuery<R> = { ...options.query, ...(view && foldsOf(view)) };
  const groupText = { msgs, text: options, weekStart };
  /** The group levels in force: the column state's, else the query's, which a server cannot be sent. */
  const levelsNow = (): RowQuery<R>['groupBy'] => (state.group?.length ? groupLevels(defs, state.group, groupText) : open ? undefined : query.groupBy);
  let groupBy = levelsNow();
  /** Range mode: the server groups or nests the rows. */
  const branched = (): boolean => (state.group?.length ?? 0) > 0 || (query.parent !== undefined && support?.tree === true);
  let rowClass = options.rowClass;
  /** Record row heights, or undefined while every row is `rh` tall. A pivot's lines are always `rh`. */
  let heights = pivot ? undefined : options.rowHeights;
  /** The search running now: its words and whether it also filters the rows. Null when there is none. */
  let search: { readonly words: readonly string[]; readonly filter: boolean } | null = null;
  /** The searched columns' screen text, kept across searches, and the words over it. */
  let cells: CellText<R> | null = null;
  let finder: Finder<R> | null = null;
  /** The searched columns in display order: the made text goes only when these change, not on a width drag. */
  /** The columns `cells` was made for, compared by identity: a rebuilt column reads its text again. */
  let searchCols: readonly Column<R>[] = [];
  /** The match `findNext` is on: its display row, and its record id except in range mode, where a row may not have arrived. */
  let found: { readonly row: number; readonly id: Id | null } | null = null;
  /** Matching rows in display order, those inside a collapsed row included. Kept per derivation. */
  let matched: { readonly of: DerivedRows; readonly rows: readonly Extract<Row, { kind: 'record' }>[] } | null = null;
  /** The row count the live region last gave for the search, so each new count is announced once. */
  let saidRows = -1;
  const treeId = (): string | undefined => options.treeColumn ?? defs.find((c) => !TOOLS.has(c.id))?.id;
  /** A pivot lays out its view's columns as defined; other grids lay out `defs` under the column state. */
  const layoutNow = (): Layout<R> => {
    if (!pivot) return layoutOf(defs, state.columns, treeId(), viewWidth);
    return layoutOf((pview?.columns ?? []) as unknown as readonly Column<R>[], pview ? state.columns : [], PIVOT_ROWS);
  };
  let viewWidth = -1;
  let lay = layoutNow();
  let pins: PinnedRows = options.pinnedRows ?? {};
  /** How many of `derived.rows` stand pinned at its start and at its end. */
  let pt = 0;
  let pb = 0;
  /** 1 while the summary row stands among the header rows, just above the body, else 0. */
  let over = 0;
  /** 1 while a visible column has an aggregate and the summary row shows, else 0. */
  let foot = 0;
  let derived: DerivedRows = { rows: [], count: 0, totals: {}, indexOf: () => -1 };
  /** `derived` before the server's aggregates replaced its own. */
  let local = derived;
  /** The rows of every page; `derived` itself without `page`. */
  let whole = derived;
  let paging: GridPage | null = pivot ? null : pageOf(view?.page ?? options.page ?? null);
  let tops: Tops | null = null;
  /** What a row of the page adds to its index to give its index in `whole`. */
  let skipped = 0;
  /** What the rows were last asked for with, and the page last reported. */
  let shape: string | undefined;
  let told = '';
  /** Range mode: the server window of the current sort and filters, its rows, and the query it was opened with. */
  let range: { readonly key: string; readonly rowsKey: string; readonly query: ServerQuery; readonly win: Branches['win']; readonly branches: Branches | null; readonly view: Pick<DerivedRows, 'rows' | 'indexOf'>; readonly stop: () => void } | null = null;
  let focus: CellFocus = { row: 0, col: 0 };
  let focusRow: Row | undefined;
  let focusId: string | undefined;
  /** False until the first render, so building the grid fires no focus event. */
  let live = false;
  /** Keyboard resize mode on a header: the column and the width Escape restores. */
  let resizing: { readonly id: string; readonly from: number } | null = null;
  /** Keyboard fill mode: the source, its corner rows (to notice a re-derive that moved them), the selection the preview replaced, and the target. */
  let filling: { readonly from: Rect; readonly top: Row | undefined; readonly bottom: Row | undefined; readonly before: GridSelection; to: FillTo | null } | null = null;
  /** Set when a header pointer gesture was a drag, so the click that ends it does not sort. */
  let dragged = false;
  /** Bumped whenever every mounted row must redraw: data, columns, or the column window changed. */
  let stamp = 0;
  let destroyed = false;
  /** The derive query, kept for the header checkbox's set of filtered records. */
  let derivedQuery: RowQuery<R> = query;
  /** What `getSelection` answers and `onSelectionChange` reports. */
  let value: GridSelection | GridQuerySelection = EMPTY_SELECTION;
  /** The id part of `value`: the rows of a query selection are not an id list, so they are left out of this one. */
  let sel: GridSelection = EMPTY_SELECTION;
  /** The query selection in force, or null while the selection is an id list. */
  let all: GridQuerySelection['all'] | null = null;
  let selRows: ReadonlySet<Id> = new Set();
  /** Records taken out of the query selection. Empty while there is none. */
  let except: ReadonlySet<Id> = new Set();
  /** The window query the selection in force was last weighed against, so a controlled grid is told once about it. */
  let checked: ServerQuery | null = null;
  let selSets: readonly { readonly rows: ReadonlySet<Id>; readonly cols: ReadonlySet<string> }[] = [];
  /** Shown bounds of the active range. */
  let activeRect: (Rect & { readonly solid: boolean }) | null = null;
  const pos: Positions = { row: (id) => derived.indexOf(id), col: (id) => lay.index.get(id) ?? -1 };
  /** The edit session. `session` holds its DOM and exists exactly while `edit` is not idle. */
  let edit: EditState<After> = IDLE;
  let session: Session | null = null;
  /** Numbers commit attempts, so a slow async check that was overtaken is ignored. */
  let attempts = 0;
  let editIds = 0;
  const editors: Readonly<Record<string, EditorFactory<R>>> = { ...EDITORS, ...options.editors };

  const grid = doc.createElement('div');
  grid.className = 'fs-grid';
  // Read once: display columns run from the inline start, so RTL mirrors every horizontal position and arrow.
  const rtl = doc.defaultView?.getComputedStyle(container).direction === 'rtl';
  if (rtl) grid.dir = 'rtl';
  /** Sign from screen x to inline x. */
  const sx = rtl ? -1 : 1;
  const arrow = (key: string): string => (rtl ? (FLIP[key] ?? key) : key);
  /**
   * Shows a tree or group toggle's chevron turned down when open, as it points to the inline end when shut, or none on
   * a leaf. A row that opens is a named button, the only way a touch screen reader has to open it: its press sends a
   * click and never a key or a double click. A leaf has nothing to open, so it stays hidden from assistive technology
   * and keeps its width as the row's indent.
   */
  const setToggle = (t: HTMLElement, open: boolean | null): void => {
    const leaf = open === null;
    t.toggleAttribute('data-leaf', leaf);
    (t.firstElementChild as Element).toggleAttribute('data-open', open === true);
    if (leaf) t.setAttribute('aria-hidden', 'true');
    else t.removeAttribute('aria-hidden');
    const label = leaf ? '' : msgs.toggleRow(!open);
    if (t.getAttribute('aria-label') !== label) {
      if (label) t.setAttribute('aria-label', label);
      else t.removeAttribute('aria-label');
    }
  };
  // Limit: RTL scrollLeft as CSSOM defines it, 0 at the start and negative toward the end (Chrome 85+, Firefox, Safari).
  // Every horizontal scroll read and write goes through these two, the place to add a legacy positive-scale engine.
  const scrollX = (): number => grid.scrollLeft * sx;
  const scrollToX = (x: number): void => {
    grid.scrollLeft = x * sx;
  };
  /** Viewport x as a distance from the grid's inline-start edge. In RTL the vertical scrollbar sits on the left, inside `clientLeft`. */
  const inlineX = (x: number, box: DOMRect): number => (rtl ? box.left + grid.clientLeft + grid.clientWidth - x : x - box.left);
  grid.style.setProperty('--fs-grid-rh', `${rh}px`);
  if (options.label) grid.setAttribute('aria-label', options.label);
  if (rowSel || cellSel) grid.setAttribute('aria-multiselectable', 'true');
  const headRow = (): HTMLElement => {
    const el = doc.createElement('div');
    el.className = 'fs-grid-row fs-grid-head';
    el.setAttribute('role', 'row');
    el.setAttribute('aria-rowindex', '0');
    return el;
  };
  const bandRows = Array.from({ length: bands }, headRow);
  const head = headRow();
  const filterRow = options.headerFilters ? headRow() : null;
  /** True while column titles break over lines and the title row is as tall as the tallest of them. */
  const headWrap = options.headerWrap === true;
  if (headWrap) head.dataset.wrap = '';
  /** What the title row is tall, measured from the titles. `rh` until they report, and never under it. */
  let headRowH = rh;
  /** The header rows together, in px, with a summary row on top. `top * rh` unless a wrapped title made the title row taller. */
  const headHeight = (): number => (top - 1) * rh + headRowH;
  // The stylesheet stacks two sticky header rows and numbers them; band rows make more of both. A title row taller
  // than the rest cannot be stacked by the stylesheet alone, so the places are written out whenever one may be.
  const placeHeads = (): void => {
    let y = 0;
    [...bandRows, head, ...(filterRow ? [filterRow] : []), ...(over ? [footRow] : [])].forEach((el, k) => {
      el.setAttribute('aria-rowindex', String(k + 1));
      if (bands || headRowH !== rh) el.style.top = `${y}px`;
      else el.style.removeProperty('top');
      y += el === head ? headRowH : rh;
    });
  };
  const body = doc.createElement('div');
  body.className = 'fs-grid-body';
  body.setAttribute('role', 'rowgroup');
  const footRow = headRow();
  footRow.className = 'fs-grid-row fs-grid-foot';
  footRow.hidden = true;
  placeHeads();
  const pinBox = (): HTMLElement => {
    const el = doc.createElement('div');
    el.className = 'fs-grid-pins';
    el.setAttribute('role', 'presentation');
    el.hidden = true;
    body.append(el);
    return el;
  };
  const pinTop = pinBox();
  const pinBottom = pinBox();
  // Copies for the eye alone: the group rows themselves stay in their places, where a screen reader and the keyboard find them.
  const stuckBox = doc.createElement('div');
  stuckBox.className = 'fs-grid-stuck';
  stuckBox.setAttribute('aria-hidden', 'true');
  const stuckRows: Slot[] = [];
  /** The groups whose header stays now, outermost first, with how far the next group pushed it up. */
  let stuck: readonly { readonly row: number; readonly push: number }[] = [];
  grid.append(...bandRows, head, ...(filterRow ? [filterRow] : []), body, footRow);
  const liveRegion = doc.createElement('div');
  liveRegion.className = 'fs-grid-live';
  liveRegion.setAttribute('role', 'status');
  const refusal = pivot ? doc.createElement('div') : null;
  if (refusal) {
    refusal.className = 'fs-grid-refused';
    refusal.setAttribute('role', 'status');
    refusal.hidden = true;
  }
  /** Next to a server pivot's error or stale note: asks the server again with the same request. */
  const again = refusal && loadComputed ? doc.createElement('button') : null;
  if (again) {
    again.type = 'button';
    again.className = 'fs-btn fs-grid-retry';
    again.dataset.variant = 'outline';
    again.dataset.size = 'xs';
    again.textContent = msgs.retry;
    again.hidden = true;
    again.addEventListener('click', () => {
      if (!asked?.answer) return;
      asked = null;
      refresh();
    });
  }
  dropFirstView(container);
  container.append(...(refusal ? [refusal] : []), ...(again ? [again] : []), grid, liveRegion);
  const pop = createPopup(container, rtl);
  const fillHandle = doc.createElement('div');
  fillHandle.className = 'fs-grid-fill';
  fillHandle.setAttribute('aria-hidden', 'true');

  const rowAxis = createScrollAxis(fixedAxis(0, rh), ROW_OVERSCAN_PX);
  /** The content height of each measured row, by record id. Kept across derivations; dropped when the cells are laid out anew. */
  const measured = new Map<Id, number>();
  /**
   * The body row axis over `derived.rows`. Every body y goes through these four, never through `index * rh`, so
   * row heights change only how the axis is built. The header, filter and summary rows keep `rh`.
   */
  let openIds: ReadonlySet<Id> = new Set(rowDetail ? (Array.isArray(view?.openDetails) ? view.openDetails : options.openDetails) : []);
  /** The display rows with an open detail, ascending. */
  let openAt: readonly number[] = [];
  const detailHeights = new Map<Id, number>();
  /**
   * The details drawn so far, by record id.
   * ponytail: each one stays in the page until it shuts, which is what keeps its text and scroll; an app that opens
   * thousands at once and scrolls through them all holds them all. Release the untouched ones if that shows.
   */
  const details = new Map<Id, { readonly el: HTMLElement; readonly cell: HTMLElement; readonly box: HTMLElement; readonly view: ReturnType<RowDetailFactory<R>>; record: R }>();
  const buildRowAxis = (n: number): Axis => {
    openAt = [...openIds].map((id) => derived.indexOf(id)).filter((i) => i >= 0 && !isPinned(i)).sort((a, b) => a - b);
    if (!heights && !openAt.length) return fixedAxis(n, rh);
    const sizes = new Float64Array(n).fill(rh);
    if (heights) for (let i = 0; i < n; i++) {
      const row = derived.rows[i];
      if (row?.kind !== 'record') continue;
      const want = heights === 'auto' ? 'auto' : heights(source.get(row.id) as R);
      // A row the app sizes itself is never measured; `rowHeight` is the floor and an answer that is not a finite number is ignored.
      sizes[i] = want === 'auto' ? (measured.get(row.id) ?? rh) : Number.isFinite(want) ? Math.min(Math.max(want, rh), MAX_ROW_PX) : rh;
    }
    for (const i of openAt) sizes[i] = (sizes[i] as number) + detailSize(i);
    return measuredAxis(sizes);
  };
  /** The height of the open detail under row `i`: as last measured, a guess before that, 0 when none is open. */
  const detailSize = (i: number): number => {
    const row = derived.rows[i];
    return row?.kind === 'record' && openIds.has(row.id) && !isPinned(i) ? (detailHeights.get(row.id) ?? 4 * rh) : 0;
  };
  /** `aria-rowindex` of display row `i`: each open detail above it is a row of the grid too. */
  const ariaRow = (i: number): number => {
    let [lo, hi] = [0, openAt.length];
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if ((openAt[mid] as number) < i) lo = mid + 1;
      else hi = mid;
    }
    return toWhole(i) + 1 + top + lo;
  };
  /** Display row `i`, or the index after the last, as an index into the rows of all pages; and back, -1 for a row of another page. */
  const toWhole = (i: number): number => {
    const n = derived.rows.length;
    return i < pt ? i : i >= n - pb ? i - n + whole.rows.length : i + skipped;
  };
  const toPage = (w: number, n = derived.rows.length): number => {
    if (w < pt) return w;
    const last = whole.rows.length - pb;
    return w >= last ? w - last + n - pb : w - skipped >= pt && w - skipped < n - pb ? w - skipped : -1;
  };
  /** Range mode: why the block of display row `i` failed. */
  const errorAt = (i: number): unknown => (i >= 0 && i < derived.rows.length ? range?.win.error(Math.min(toWhole(i), whole.rows.length - 1)) : undefined);
  /** Top of row `i` in the body, in content px. `rowTop(count)` is the body height. */
  const rowTop = (i: number): number => itemStart(rowAxis.axis, Math.min(Math.max(i, 0), rowAxis.axis.count));
  const rowSize = (i: number): number => rowTop(i + 1) - rowTop(i);
  /** The body row at content y, clamped to the shown rows; -1 while there are none. */
  const rowAt = (y: number): number => Math.min(itemAt(rowAxis.axis, y), derived.rows.length - 1);
  /**
   * Rows past what a browser lays out: the body holds a window of them and `rowCap.offset` slides it. Under the
   * cap the offset stays 0, the body is as tall as the rows, and every row keeps the place it had.
   */
  const rowCap = options.rowCap ?? createScrollCap();
  /** True while the rows are taller than the body may be. Everything below is the plain path while it is false. */
  const capped = (): boolean => axisExtent(rowAxis.axis) > MAX_EXTENT_PX;
  /** The heights of the pinned rows at the top and at the bottom, which cover that much of the scrollport. */
  const pinnedTop = (): number => rowTop(pt);
  const pinnedBottom = (): number => rowTop(derived.rows.length) - rowTop(derived.rows.length - pb);
  const isPinned = (i: number): boolean => i < pt || i >= derived.rows.length - pb;
  /** The scrollport the rows have, under the header rows and over the summary row. */
  const rowViewport = (): number => Math.max(0, grid.clientHeight - headHeight() - foot * rh);
  /** False while the grid is not laid out, in a hidden tab: every measurement off it reads 0. */
  const shown = (): boolean => grid.clientHeight > 0;
  /** The scrollport last measured. A hidden grid measures none, and the cap keeps the one it had. */
  let capPort = 0;
  /** What to tell the cap the scrollport is: a reading only while there is one to take. */
  const capViewport = (): number => (shown() ? (capPort = rowViewport()) : capPort);
  /** The offset the mounted rows were placed at. */
  let placedAt = 0;
  /** Where row `i` sits in the body. */
  const bodyTop = (i: number): number => {
    if (i < pt) return rowTop(i);
    if (i >= derived.rows.length - pb) return rowTop(i) - rowTop(derived.rows.length - pb);
    if (!capped()) return rowTop(i);
    // A row mounted outside the window, to hold focus or an open editor, goes above the body once the rows are
    // capped: its own place can be past what a browser lays out, and a place past the body would lengthen the
    // scrollbar. Above the body it stays behind the sticky header, whatever the reader has scrolled to.
    const { start, end } = rowAxis.range();
    return i < start || i >= end ? -rowSize(i) : rowTop(i) - rowCap.offset;
  };
  /** Gives the body the height a browser takes and moves the mounted rows if that slid the window. */
  const sizeBody = (): void => {
    rowCap.resize(axisExtent(rowAxis.axis), capViewport());
    body.style.height = `${rowCap.extent}px`;
    for (const [el, size, k] of [[pinTop, pinnedTop(), pt], [pinBottom, pinnedBottom(), pb]] as const) {
      el.hidden = !k;
      el.style.height = `${size}px`;
    }
    pinTop.style.top = `${headHeight()}px`;
    pinBottom.style.bottom = `${foot * rh}px`;
    // `placedAt` is still set when the rows just came back under the cap, where the bar has to move to them.
    if ((capped() || placedAt !== 0) && shown() && grid.scrollTop !== rowCap.element) scrollToY(rowCap.position);
    repositionRows();
  };
  /** Puts the mounted rows where the window sits, after it slid under them. */
  const repositionRows = (): void => {
    if (rowCap.offset === placedAt) return;
    placedAt = rowCap.offset;
    for (const [i, s] of mounted) s.el.style.top = `${bodyTop(i)}px`;
    placeDetails();
  };
  /** Puts each detail under its row, on screen or not. One whose row does not show now waits unseen. */
  const placeDetails = (): void => {
    for (const [id, d] of details) {
      const i = derived.indexOf(id);
      const on = i >= 0 && !isPinned(i);
      d.el.style.visibility = on ? '' : 'hidden';
      d.el.style.top = on ? `${bodyTop(i) + rowSize(i) - detailSize(i)}px` : '-100000px';
      if (!on) continue;
      d.el.setAttribute('aria-rowindex', String(ariaRow(i) + 1));
      if (isTree()) d.el.setAttribute('aria-level', String(Number(mounted.get(i)?.el.getAttribute('aria-level') ?? 1) + 1));
      d.cell.setAttribute('aria-colspan', String(lay.cols.length));
      d.cell.setAttribute('aria-label', msgs.detailOf(nameOf(d.record)));
    }
  };
  /** The detail of this grid's own an element is in. A grid inside a detail may have details too: those are not it. */
  const detailOf = (t: EventTarget | null): Element | null => (t instanceof Element && [...details.values()].find((d) => d.el.contains(t))?.el) || null;
  const idOfDetail = (el: Element): Id | undefined => [...details].find(([, d]) => d.el === el)?.[0];
  const shutDetail = (id: Id): void => {
    const d = details.get(id);
    if (!d) return;
    detailGauge.unobserve(d.cell);
    details.delete(id);
    detailHeights.delete(id);
    d.view.unmount?.();
    d.el.remove();
  };
  /** Draws the open details of `rows` and answers with the ones that are new, which stand last in the body. */
  const drawDetails = (rows: readonly number[]): ReadonlySet<Element> => {
    const fresh = new Set<Element>();
    for (const [id, d] of details) {
      const record = source.get(id) as R | undefined;
      // In range mode a record can leave the window and come back.
      if (!openIds.has(id) || (record === undefined && !open)) shutDetail(id);
      else if (record !== undefined && record !== d.record) d.view.update?.({ id, record: (d.record = record) });
    }
    for (const i of rows) {
      const row = derived.rows[i];
      if (row?.kind !== 'record' || !rowDetail || !openIds.has(row.id) || details.has(row.id) || isPinned(i)) continue;
      const [el, cell, box] = [doc.createElement('div'), doc.createElement('div'), doc.createElement('div')];
      el.className = 'fs-grid-detail';
      el.setAttribute('role', 'row');
      cell.className = 'fs-grid-dcell';
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-colindex', '1');
      cell.tabIndex = -1;
      cell.append(box);
      el.append(cell);
      body.append(el);
      fresh.add(el);
      const record = source.get(row.id) as R;
      details.set(row.id, { el, cell, box, view: rowDetail(box, { id: row.id, record }), record });
      detailGauge.observe(cell, { box: 'border-box' });
    }
    placeDetails();
    return fresh;
  };
  const setOpen = (ids: readonly Id[]): void => {
    const had = focusedIn();
    openIds = new Set(rowDetail ? ids : []);
    relayoutRows();
    grid.setAttribute('aria-rowcount', rowCount());
    drawHeaders();
    restoreFocus(had);
  };
  const toggleDetail = (id: Id): void => {
    if (isPinned(derived.indexOf(id))) return;
    const ids = [...flip(openIds, id)];
    setOpen(ids);
    options.onOpenDetailsChange?.(ids);
  };
  /** Focus on the detail under row `i`, scrolled into view. False when none is open there. */
  const focusDetail = (i: number): boolean => {
    const row = derived.rows[i];
    const d = row?.kind === 'record' ? details.get(row.id) : undefined;
    if (!d || !openAt.includes(i)) return false;
    const [y, h] = [rowTop(i + 1) - detailSize(i), detailSize(i)];
    const [from, to] = [rowPos() + pinnedTop() + stuckOver(i), rowPos() + rowAxis.viewport - pinnedBottom()];
    if (y < from || h > to - from) scrollToY(rowPos() + y - from);
    else if (y + h > to) scrollToY(rowPos() + y + h - to);
    sync();
    d.cell.focus({ preventScroll: true });
    return true;
  };
  /** Keys inside a detail are its own; on its cell they move out of it, up and down, and into its content. */
  const detailKey = (e: KeyboardEvent): boolean => {
    const el = detailOf(e.target);
    const id = el ? idOfDetail(el) : undefined;
    if (id === undefined) return false;
    const { cell } = details.get(id) as { readonly cell: HTMLElement };
    const at = derived.indexOf(id);
    if (e.target !== cell) {
      if (e.key !== 'Escape' || e.defaultPrevented) return true;
      cell.focus({ preventScroll: true });
    } else if (e.key === 'ArrowUp' || e.key === 'Escape') setFocus({ row: at, col: focus.col }, true);
    else if (e.key === 'ArrowDown') setFocus({ row: at + 1 < derived.rows.length + foot ? at + 1 : at, col: focus.col }, true);
    else if (e.key === 'Enter' || e.key === 'F2') cell.querySelector<HTMLElement>('input,select,textarea,button,a[href],[contenteditable],[tabindex]')?.focus();
    else return true;
    e.preventDefault();
    return true;
  };
  /** The last scroll top this grid wrote, so a scroll event tells the reader's scrolling from its own. */
  let wrote = -1;
  /** Moves the view to content y. The caller calls `sync` after, as it always did, which draws the rows it reached. */
  const scrollToY = (y: number): void => {
    rowCap.go(y);
    // A hidden grid takes no scroll position and reads back 0. Writing one would throw away the place it is to
    // come back to, so the cap holds the move and the grid takes it when it is shown.
    if (!shown()) return;
    grid.scrollTop = rowCap.element;
    wrote = grid.scrollTop;
    // The browser refuses a place past the body, which it has while the body is about to be made taller.
    if (wrote !== rowCap.element) rowCap.read(wrote);
  };
  /**
   * The content position now. The element is read first: a caller may have moved it, as the Gantt moves the pane it
   * keeps beside this one, and the scroll event that would have told the cap has not run yet.
   */
  const rowPos = (): number => {
    if (shown()) rowCap.read(grid.scrollTop);
    return rowCap.position;
  };
  /** The last PageUp or PageDown: the row it left and the row it reached, so the opposite key undoes exactly it. */
  let paged: { readonly from: number; readonly to: number } | null = null;
  /**
   * Where a move the grid itself started is taking the view (`focusCell`, End, `findNext`, an arrow key). A row that
   * grows while it is on the way would push the destination off screen, so until the reader scrolls, a new measurement
   * shows this cell again instead of holding the first row still.
   */
  let goal: CellFocus | null = null;
  const colAxis = createScrollAxis(lay.center, COLUMN_OVERSCAN);
  const headCells = new Map<number, HTMLElement>();
  const filterCells = new Map<number, HTMLElement>();
  const footCells = new Map<number, HTMLElement>();
  /** By band row: band cells by their index in the row. */
  const bandCells = bandRows.map(() => new Map<number, HTMLElement>());
  /**
   * Grows or shrinks the band rows to `n` and renumbers the header rows under them. A pivot keeps the rows of its
   * column levels; `setColumns` can change how many the other grids need.
   */
  const setBandRows = (n: number): void => {
    if (n === bands) return;
    while (bands > n) {
      (bandRows.pop() as HTMLElement).remove();
      bandCells.pop();
      bands--;
    }
    while (bands < n) {
      bandRows.push(grid.insertBefore(headRow(), head));
      bandCells.push(new Map());
      bands++;
    }
    placeTops();
  };
  const placeTops = (): void => {
    top = bands + (options.headerFilters ? 2 : 1) + over;
    HEAD = -(options.headerFilters ? 2 : 1) - over;
    placeHeads();
  };
  /** Shows the summary row at its edge, or not at all. The focused header cell keeps its row. */
  const placeFoot = (): void => {
    const on = footOf();
    const up = pins.totals === 'top' ? on : 0;
    foot = on - up;
    footRow.hidden = !on;
    if (up === over) return;
    if (focus.row < 0) focus = { ...focus, row: Math.min(0, focus.row + over - up) };
    over = up;
    footRow.className = `fs-grid-row ${up ? 'fs-grid-head fs-grid-total' : 'fs-grid-foot'}`;
    footRow.style.removeProperty('top');
    if (up) grid.insertBefore(footRow, body);
    else grid.append(footRow);
    placeTops();
  };
  const mounted = new Map<number, Slot>();
  /** The display row each body row element shows. */
  const indexOfEl = new WeakMap<Element, number>();
  const spare: Slot[] = [];
  /** Cells whose column has `mount`, by cell element. */
  const bound = new Map<HTMLElement, Bound<R>>();
  const release = (c: HTMLElement): void => {
    const b = bound.get(c);
    if (!b) return;
    bound.delete(c);
    b.view.unmount();
  };
  const releaseAll = (): void => {
    for (const c of bound.keys()) release(c);
  };
  /** Mounts the column's content once per cell element and record; a new value of the same record goes to `update`. */
  const bind = (c: HTMLElement, target: HTMLElement, mount: NonNullable<ColumnDef<R>['mount']>, id: Id, record: R, value: Scalar): void => {
    const b = bound.get(c);
    if (b?.id === id) {
      if (b.record === record && Object.is(b.value, value)) return;
      b.record = record;
      b.value = value;
      b.view.update({ id, value, record });
      return;
    }
    release(c);
    bound.set(c, { id, record, value, view: mount(target, { id, value, record }) });
  };

  const isTree = (): boolean => (pivot ? pivot.rows.length > 1 : open ? branched() : query.parent !== undefined || (groupBy?.length ?? 0) > 0);
  const isCenter = (d: number): boolean => d >= lay.left && d < lay.right;
  const sideOf = (d: number): number => (d < lay.left ? 0 : d < lay.right ? 1 : 2);
  const editorName = (def: ColumnDef<R>): string => def.editor ?? DEFAULT_EDITOR[def.type ?? 'text'];
  const selectable = (id: Id): boolean => source.selectable?.(id) !== false;
  const writable = (id: Id): boolean => source.editable?.(id) !== false;
  const editable = (def: Column<R> | undefined): def is Column<R> => def !== undefined && def.set !== undefined && source.transact !== undefined && !TOOLS.has(def.id);
  /** Whether this one cell takes an edit: its column, its record and the column's own word on the record. */
  const opens = (def: Column<R> | undefined, id: Id): def is Column<R> => editable(def) && writable(id) && (!def.editable || def.editable(source.get(id) as R));
  /** Display cell of the edit session, -1 parts when not shown. */
  const editAt = (): CellFocus => (edit.kind === 'idle' ? { row: -1, col: -1 } : { row: derived.indexOf(edit.cell.row), col: lay.index.get(edit.cell.col) ?? -1 });
  const defOf = (id: string): Column<R> | undefined => defs.find((c) => c.id === id);
  const colOf = (cell: Element): number => Number(cell.getAttribute('aria-colindex')) - 1;

  /** Display columns a row renders: pinned, the column window, and the `extra` unpinned columns outside it. */
  /**
   * Unpinned display columns that wrap, while rows are measured. They stay mounted outside the column window: a row
   * whose height comes from a wrapping cell would otherwise change height as the reader scrolls sideways past it.
   */
  let wrapCols: readonly number[] = [];
  const columnsFor = (extra: readonly number[]): number[] => {
    const out: number[] = [];
    for (let d = 0; d < lay.left; d++) out.push(d);
    for (const c of mountIndices(colAxis.range(), [...extra.filter(isCenter), ...wrapCols].map((d) => d - lay.left))) out.push(c + lay.left);
    for (let d = lay.right; d < lay.cols.length; d++) out.push(d);
    return out;
  };

  const makeCell = (d: number, role: string): HTMLElement => {
    const c = doc.createElement('div');
    c.className = 'fs-grid-cell';
    c.setAttribute('role', role);
    c.setAttribute('aria-colindex', String(d + 1));
    c.tabIndex = -1;
    c.style.width = `${lay.widths[d]}px`;
    const align = lay.cols[d]?.align;
    if (align) c.style.textAlign = align === 'center' ? align : (align === 'end') !== rtl ? 'right' : 'left';
    if (lay.cols[d]?.type === 'number') c.dataset.numeric = '';
    if (d < lay.left) {
      c.dataset.pin = 'left';
      c.style.insetInlineStart = `${lay.stick[d]}px`;
    } else if (d >= lay.right) {
      c.dataset.pin = 'right';
      c.style.insetInlineEnd = `${lay.stick[d]}px`;
      if (d === lay.right) c.style.marginInlineStart = 'auto';
    } else {
      c.style.insetInlineStart = `${lay.leftWidth + itemStart(lay.center, d - lay.left)}px`;
    }
    return c;
  };

  /**
   * A cell's text box. `dir=auto` gives it its text's direction, so an overflowing value keeps its own start and ends in
   * the ellipsis, also in the other direction than the grid's: the cell's `text-align` stays the grid's.
   */
  const textSpan = (): HTMLElement => {
    const s = doc.createElement('span');
    s.className = 'fs-grid-text';
    s.dir = 'auto';
    return s;
  };
  /** `c`'s text box, made in place of its content when the cell had none. */
  const textOf = (c: HTMLElement): HTMLElement => {
    const f = c.firstElementChild;
    if (f?.className === 'fs-grid-text') return f as HTMLElement;
    const s = textSpan();
    c.replaceChildren(s);
    return s;
  };
  /** The toggle and label of tree and group cells, by node: the fill handle and the editor are appended to the same cell. */
  const toggled = new WeakMap<HTMLElement, { readonly toggle: HTMLElement; readonly label: HTMLElement }>();
  const withToggle = (c: HTMLElement): HTMLElement => {
    // `role=button` on a span, not a `button` element: a screen reader gets the same control, and every row keeps the
    // element it had, so a page or a test that reaches for a `button` in the body still finds only the ones it meant.
    const toggle = doc.createElement('span');
    toggle.className = 'fs-grid-toggle';
    toggle.role = 'button';
    toggle.tabIndex = -1;
    toggle.setAttribute('aria-hidden', 'true');
    toggle.append(icon(container, 'chevron-right', options.icons));
    const label = textSpan();
    c.classList.add('fs-grid-tree');
    c.append(toggle, label);
    toggled.set(c, { toggle, label });
    return c;
  };

  const makeBodyCell = (d: number): HTMLElement => {
    const c = makeCell(d, pivot && d === lay.tree ? 'rowheader' : 'gridcell');
    if (lay.cols[d]?.wrap) c.dataset.wrap = '';
    return d === lay.tree ? withToggle(c) : c;
  };

  const makeGroupCell = (): HTMLElement => {
    const c = doc.createElement('div');
    c.className = 'fs-grid-cell fs-grid-group';
    c.dataset.pin = 'left';
    c.style.insetInlineStart = '0px';
    c.setAttribute('role', 'gridcell');
    c.setAttribute('aria-colindex', '1');
    c.setAttribute('aria-colspan', String(lay.cols.length));
    c.tabIndex = -1;
    return withToggle(c);
  };

  /** The checkbox of a checkbox-column cell. Pointer events go to the cell, so it never takes focus or toggles itself. */
  const drawCheck = (c: HTMLElement, label: string, checked: boolean, mixed = false): void => {
    let box = c.firstChild as HTMLInputElement | null;
    if (!box) {
      box = doc.createElement('input');
      box.type = 'checkbox';
      box.className = 'fs-grid-check';
      box.tabIndex = -1;
      box.setAttribute('aria-label', label);
      c.append(box);
    }
    box.checked = checked;
    box.indeterminate = mixed;
  };

  /** The button that opens and shuts a record's detail. None on a pinned row. */
  const drawOpen = (c: HTMLElement, id: Id, record: R, pinned: boolean): void => {
    let b = c.firstElementChild as HTMLElement | null;
    if (!b) {
      b = doc.createElement('span');
      b.className = 'fs-grid-open';
      b.setAttribute('role', 'button');
      b.tabIndex = -1;
      b.append(icon(container, 'chevron-right', options.icons));
      c.append(b);
    }
    b.hidden = pinned;
    b.setAttribute('aria-expanded', String(openIds.has(id)));
    b.setAttribute('aria-label', msgs.toggleDetail(!openIds.has(id), nameOf(record)));
  };

  /** The handle of a record's row. None on a record the source keeps out of editing or a pinned one, which cannot be moved. */
  const drawGrip = (c: HTMLElement, record: R, locked: boolean, pinned: boolean): void => {
    let grip = c.firstElementChild as HTMLElement | null;
    if (!grip) {
      grip = doc.createElement('span');
      grip.className = 'fs-grid-grip';
      grip.setAttribute('role', 'button');
      grip.tabIndex = -1;
      grip.setAttribute('aria-haspopup', 'menu');
      grip.append(icon(container, 'grip-vertical', options.icons));
      c.append(grip);
    }
    grip.hidden = locked || pinned;
    grip.setAttribute('aria-label', msgs.moveRow(nameOf(record)));
  };

  let filtered: { readonly of: DerivedRows; readonly ids: readonly Id[] } | null = null;
  /** Every record that passes the filters, collapsed ones included: what the header checkbox selects. */
  const filteredIds = (): readonly Id[] => {
    if (filtered?.of !== derived) {
      const f = derivedQuery.filter;
      // Limit: range mode selects the rows received so far, read in one pass over the window per redraw. A server
      // side "select all" needs a selection that is a query rather than ids.
      const ids = range
        ? whole.rows.flatMap((r) => (r?.kind === 'record' ? [r.id] : []))
        : f
        ? source.ids().filter((id) => {
            const r = source.get(id);
            return r !== undefined && f(r);
          })
        : source.ids();
      filtered = { of: derived, ids: source.selectable ? ids.filter(selectable) : ids };
    }
    return filtered.ids;
  };
  let headCount: { readonly of: DerivedRows; readonly sel: GridSelection; readonly n: number } | null = null;
  const selectedFiltered = (): number => {
    if (headCount?.of === derived && headCount.sel === sel) return headCount.n;
    let n = 0;
    for (const id of filteredIds()) if (selRows.has(id)) n++;
    headCount = { of: derived, sel, n };
    return n;
  };

  /**
   * A web font that loads late or a text size changed on an ancestor breaks a title elsewhere without a header draw.
   * Measured on the next frame, not in the delivery, for the reason `gauge` gives.
   */
  const headGauge = new ResizeObserver(() => {
    if (!headFramed) headFramed = requestAnimationFrame(() => {
      headFramed = 0;
      if (!destroyed) measureHead();
    });
  });
  let headFramed = 0;
  const makeHeadCell = (d: number): HTMLElement => {
    const c = makeCell(d, 'columnheader');
    const def = lay.cols[d] as ColumnDef<R>;
    if (TOOLS.has(def.id)) return c;
    const label = doc.createElement('span');
    label.className = 'fs-grid-label';
    label.dir = 'auto';
    label.textContent = def.header;
    const sort = doc.createElement('span');
    sort.className = 'fs-grid-sort';
    sort.setAttribute('aria-hidden', 'true');
    sort.append(icon(container, 'arrow-up', options.icons), icon(container, 'arrow-down', options.icons), doc.createElement('span'));
    const menu = doc.createElement('button');
    menu.type = 'button';
    menu.className = 'fs-btn fs-grid-menu';
    menu.dataset.variant = 'ghost';
    menu.dataset.size = 'xs';
    menu.dataset.icon = '';
    menu.tabIndex = -1;
    menu.append(icon(container, 'more-vertical', options.icons));
    menu.setAttribute('aria-label', msgs.columnMenu(def.header));
    menu.setAttribute('aria-haspopup', 'menu');
    c.append(label, sort, menu);
    if (headWrap) headGauge.observe(label);
    // A pivot's columns are not resized.
    if (!pivot) {
      const grip = doc.createElement('div');
      grip.className = 'fs-grid-resizer';
      grip.setAttribute('aria-hidden', 'true');
      c.append(grip);
    }
    if (lay.cols[d]?.unserved?.sort) c.title = msgs.cannotSort(def.header);
    return c;
  };

  const drawHeadCell = (d: number, c: HTMLElement): void => {
    const id = lay.cols[d]?.id;
    c.tabIndex = focus.row === HEAD && d === focus.col ? 0 : -1;
    if (id === SELECT_COLUMN) {
      if (all) {
        // The query selection holds every row, so the header is checked until the user takes one out.
        drawCheck(c, msgs.selectAll, except.size === 0, except.size > 0);
        return;
      }
      const n = selectedFiltered();
      const shown = filteredIds().length;
      const checked = n > 0 && n === shown;
      // A selected row the filter hides, or range mode has not received, is still selected, so the header is mixed, not unchecked.
      drawCheck(c, msgs.selectAll, checked, !checked && selRows.size > 0);
      return;
    }
    if (TOOLS.has(id)) return c.setAttribute('aria-label', lay.cols[d]?.header ?? '');
    // A pivot numbers only the sort keys of its view's columns, the ones that order its lines.
    const sort = pivot ? state.sort.filter((s) => lay.index.has(s.col)) : state.sort;
    const at = sort.findIndex((s) => s.col === id);
    const dir = sort[at]?.dir;
    // ARIA suggests aria-sort on one header; with several sort keys each one is exposed so none is hidden from assistive tech.
    if (dir) c.setAttribute('aria-sort', dir === 'asc' ? 'ascending' : 'descending');
    else c.removeAttribute('aria-sort');
    const priority = dir && sort.length > 1 ? at + 1 : 0;
    const mark = c.children[1] as HTMLElement;
    if (mark.dataset.dir !== dir) {
      if (dir) mark.dataset.dir = dir;
      else delete mark.dataset.dir;
    }
    setText(mark.lastChild!, priority ? String(priority) : '');
    // The visible number is aria-hidden text; aria-sort carries only the direction, so the name carries the priority.
    // The bands above the column are not read as its header, so the name carries them too, the outermost first.
    // Always a name: the header's own text and its menu button's name sit in the same cell, and a header without a
    // name of its own reads as both, "Start Start column menu".
    const band = lay.cols[d]?.headerBands?.filter((s) => s !== '') ?? [];
    const name = band.length ? `${band.join(', ')}, ${lay.cols[d]?.header ?? ''}` : (lay.cols[d]?.header ?? '');
    if (!name) c.removeAttribute('aria-label');
    else c.setAttribute('aria-label', priority ? msgs.sortPriority(name, priority) : name);
    c.toggleAttribute('data-resizing', resizing?.id === id);
  };

  const makeFilterCell = (d: number): HTMLElement => {
    const c = makeCell(d, 'gridcell');
    c.classList.add('fs-grid-fcell');
    const def = lay.cols[d] as Column<R>;
    if (pivot && def.id === PIVOT_ROWS) {
      // The row header holds the date filter of each row date level's column.
      for (const id of new Set(pivot.rows.flatMap((l) => (typeof l === 'string' ? [] : [l.column])))) {
        const col = defOf(id);
        if (col && col.filterable !== false) c.append(...filterEditors(container, col, filterOf(state, id), (f) => commit(setFilter(state, id, f)), () => {}, msgs, ['date'], options.icons, dates));
      }
    } else if (def.filterable !== false) {
      const change = (f: Parameters<typeof setFilter>[2]): void => commit(setFilter(state, def.id, f));
      c.append(...filterEditors(container, def, filterOf(state, def.id), change, (b) => openSetFilter(def, b), msgs, open && served(def.id), options.icons, dates));
    } else if (def.unserved?.filter) {
      const why = doc.createElement('span');
      why.className = 'fs-grid-why';
      why.textContent = msgs.noServerFilter;
      why.title = msgs.cannotFilter(def.header);
      c.append(why);
    }
    return c;
  };

  /** A summary cell holds the function name and the value apart, so a narrow column cuts the name before the value. */
  const makeFootCell = (d: number): HTMLElement => {
    const c = makeCell(d, 'gridcell');
    c.style.justifyContent = lay.cols[d]?.align ?? '';
    const fn = doc.createElement('span');
    fn.className = 'fs-grid-aggfn';
    c.append(fn, doc.createElement('span'));
    return c;
  };

  /** A header band: one header cell across its columns, its label kept in view while they scroll. */
  const makeBand = (b: PivotBand): HTMLElement => {
    const c = doc.createElement('div');
    c.className = 'fs-grid-cell fs-grid-band';
    // A nameless band fills a gap between pinned columns, which sit in line: it heads no column. A pivot names them all.
    const named = pivot !== undefined || b.label !== '';
    c.setAttribute('role', named ? 'columnheader' : 'presentation');
    if (named) {
      c.setAttribute('aria-colindex', String(b.from + 1));
      if (b.to - b.from > 1) c.setAttribute('aria-colspan', String(b.to - b.from));
    }
    if (b.from < lay.left || b.from >= lay.right) {
      let w = 0;
      for (let d = b.from; d < b.to; d++) w += lay.widths[d] as number;
      c.style.width = `${w}px`;
      if (b.from < lay.left) {
        c.dataset.pin = 'left';
        c.style.insetInlineStart = `${lay.stick[b.from]}px`;
      } else {
        c.dataset.pin = 'right';
        c.style.insetInlineEnd = `${lay.stick[b.to - 1]}px`;
        if (b.from === lay.right) c.style.marginInlineStart = 'auto';
      }
    } else {
      const x = itemStart(lay.center, b.from - lay.left);
      c.style.insetInlineStart = `${lay.leftWidth + x}px`;
      c.style.width = `${itemStart(lay.center, b.to - lay.left) - x}px`;
    }
    const label = doc.createElement('span');
    label.dir = 'auto';
    label.textContent = b.label;
    c.title = b.label;
    c.append(label);
    return c;
  };

  /** The pivot bands over the pinned columns and the column window. A row's bands are in display order, never overlap, and never cross a side. */
  const drawBands = (): void => {
    const lo = colAxis.range().start + lay.left;
    const hi = Math.min(colAxis.range().end + lay.left, lay.right);
    placed.forEach((row, k) => {
      let i = 0;
      let j = row.length;
      while (i < j) {
        const m = (i + j) >>> 1;
        if ((row[m] as PivotBand).to > lo) j = m;
        else i = m + 1;
      }
      const shown: number[] = [];
      for (let b = 0; b < row.length && (row[b] as PivotBand).from < lay.left; b++) shown.push(b);
      for (let b = Math.max(i, shown.length); b < row.length && (row[b] as PivotBand).from < hi; b++) shown.push(b);
      let r = row.length;
      while (r > 0 && (row[r - 1] as PivotBand).from >= lay.right) r--;
      for (let b = r; b < row.length; b++) shown.push(b);
      syncCells(bandRows[k] as HTMLElement, bandCells[k] as Map<number, HTMLElement>, shown, (b) => makeBand(row[b] as PivotBand));
    });
  };

  const drawHeaders = (): void => {
    drawBands();
    const want = (row: number): number[] => columnsFor(focus.row === row ? [focus.col] : []);
    // Every column's title is mounted while they wrap, not only the ones on screen: the row is as tall as the
    // tallest title, and a title measured only once the reader scrolls to it would change that height under them.
    syncCells(head, headCells, headWrap ? lay.cols.map((_, d) => d) : want(HEAD), makeHeadCell);
    for (const [d, c] of headCells) drawHeadCell(d, c);
    if (headWrap) measureHead();
    if (filterRow) {
      const at = -1 - over;
      syncCells(filterRow, filterCells, want(at), makeFilterCell);
      for (const [d, c] of filterCells) c.tabIndex = focus.row === at && d === focus.col ? 0 : -1;
    }
    if (!foot && !over) return;
    const n = over ? -1 : derived.rows.length;
    const stale = staleShown();
    footRow.classList.toggle('fs-grid-stale', stale);
    footRow.setAttribute('aria-rowindex', String(over ? top : ariaRow(n)));
    syncCells(footRow, footCells, want(n), makeFootCell);
    for (const [d, c] of footCells) {
      c.tabIndex = focus.row === n && d === focus.col ? 0 : -1;
      const col = lay.cols[d] as Column<R>;
      const total = pview?.total;
      const full = pivot ? (total ? display(col, total as unknown as R) : '') : col.agg ? aggText(col, derived.totals[col.id], msgs.aggregate) : d === lay.tree ? msgs.total : '';
      // A pivot total is a value alone, with no function name to cut first.
      const fn = col.agg?.fn ? full.indexOf(' ') + 1 : 0;
      setText(c.firstChild!, full.slice(0, fn));
      setText(c.lastChild!, full.slice(fn));
      c.title = stale && col.agg && full ? `${full} (${msgs.staleAggregates})` : full;
    }
  };

  /** The slot's one full-width cell, made in place of its cells. Group rows and range placeholders draw into it. */
  const wideCell = (slot: Slot): HTMLElement => {
    if (!slot.group) {
      for (const c of slot.cells.values()) release(c);
      slot.el.replaceChildren();
      slot.cells.clear();
      slot.group = makeGroupCell();
      slot.el.append(slot.group);
    }
    return slot.group;
  };

  const drawGroup = (slot: Slot, row: Extract<Row, { kind: 'group' }>, active: boolean): void => {
    const { el } = slot;
    const g = wideCell(slot);
    g.tabIndex = active ? 0 : -1;
    g.style.paddingInlineStart = `${8 + row.depth * INDENT_PX}px`;
    const parts = toggled.get(g)!;
    setToggle(parts.toggle, !row.collapsed);
    const label = msgs.groupRow(groupLabel(row, groupBy, lay.cols, msgs.aggregate), row);
    setText(parts.label, label);
    const stale = staleShown();
    g.classList.toggle('fs-grid-stale', stale);
    const title = stale ? `${label} (${msgs.staleAggregates})` : label;
    if (g.title !== title) g.title = title;
    el.setAttribute('aria-level', String(row.depth + 1));
    el.setAttribute('aria-expanded', String(!row.collapsed));
    el.removeAttribute('aria-selected');
  };

  const inRange = (i: number, d: number): boolean => {
    const r = derived.rows[i];
    const id = lay.cols[d]?.id;
    return r?.kind === 'record' && id !== undefined && selSets.some((s) => s.rows.has(r.id) && s.cols.has(id));
  };

  /** Range fill and an outline on the edges of the selected cells. Only mounted cells are drawn, so a range follows virtualization. */
  const drawRangeCell = (c: HTMLElement, i: number, d: number): void => {
    const on = selSets.length > 0 && inRange(i, d);
    c.setAttribute('aria-selected', String(on));
    c.toggleAttribute('data-range', on);
    if (!on) {
      c.style.boxShadow = '';
      return;
    }
    const edges = [
      inRange(i - 1, d) ? '' : `inset 0 2px 0 0 ${RANGE_LINE}`,
      inRange(i, d + 1) ? '' : `inset ${-2 * sx}px 0 0 0 ${RANGE_LINE}`,
      inRange(i + 1, d) ? '' : `inset 0 -2px 0 0 ${RANGE_LINE}`,
      inRange(i, d - 1) ? '' : `inset ${2 * sx}px 0 0 0 ${RANGE_LINE}`,
    ];
    c.style.boxShadow = edges.filter(Boolean).join(',');
  };

  const isData = (d: number): boolean => d >= 0 && d < lay.cols.length && !TOOLS.has(lay.cols[d]?.id);
  /** The focused body cell as a rectangle, when it is a record's data cell. */
  const focusRect = (): (Rect & { readonly solid: boolean }) | null =>
    derived.rows[focus.row]?.kind === 'record' && isData(focus.col) ? { top: focus.row, bottom: focus.row, left: focus.col, right: focus.col, solid: true } : null;
  /** What paste and fill act on: the active range when its shown cells form one rectangle, else the focused cell. */
  const actOn = (): Rect | null => (sel.ranges.length ? (activeRect?.solid ? activeRect : null) : focusRect());

  let someEdit: { readonly of: readonly Column<R>[]; readonly some: boolean } | null = null;
  /** Whether any shown column takes an editor at all, which is what makes a cell that does not worth announcing. */
  const someEditable = (): boolean => {
    if (someEdit?.of !== lay.cols) someEdit = { of: lay.cols, some: lay.cols.some((c) => editable(c)) };
    return someEdit.some;
  };

  /** `onlyNew`: draw only the cells this call adds, after the column window moved and nothing else changed. */
  const drawRecord = (slot: Slot, row: Extract<Row, { kind: 'record' }>, i: number, active: boolean, onlyNew = false): void => {
    const { el } = slot;
    if (slot.group) {
      slot.group.remove();
      slot.group = null;
    }
    const groupDepth = row.group === null ? 0 : (groupBy?.length ?? 0);
    const auto = autoRow(row);
    if (isTree()) el.setAttribute('aria-level', String(groupDepth + row.level + 1));
    else el.removeAttribute('aria-level');
    if (isTree() && row.hasChildren) el.setAttribute('aria-expanded', String(row.expanded));
    else el.removeAttribute('aria-expanded');
    if (rowSel) el.setAttribute('aria-selected', String(picked(row.id)));
    const record = source.get(row.id) as R;
    /** Display columns of this row's cells that hold a search word, and which of them is the current match. */
    const hit = finder ? finder.found(record) : null;
    const now = hit !== null && hit.length > 0 && i === foundRow() ? (hit[0] as number) : -1;
    const fill = cellSel ? actOn() : null;
    /** A record the source keeps out of editing: every cell of it is read-only, whatever its column allows. */
    const locked = !writable(row.id);
    const editCol = session && edit.kind !== 'idle' && edit.cell.row === row.id ? (lay.index.get(edit.cell.col) ?? -1) : -1;
    const added = onlyNew ? new Set<HTMLElement>() : null;
    const make = (d: number): HTMLElement => {
      const c = makeBodyCell(d);
      added?.add(c);
      return c;
    };
    syncCells(el, slot.cells, columnsFor([...(active ? [focus.col] : []), editCol]), make, release);
    for (const [d, c] of slot.cells) {
      if (added && !added.has(c)) continue;
      c.tabIndex = active && d === focus.col ? 0 : -1;
      const col = lay.cols[d] as Column<R>;
      // A cell no editor opens on says so, as long as a cell beside it does take one: in a grid where nothing is
      // edited the state is the whole table's and saying it cell by cell tells a reader nothing. Written before the
      // branches that go on to the next cell, so no recycled cell keeps the mark of the cell it was.
      if (someEditable() && !TOOLS.has(col.id) && !opens(col, row.id)) c.setAttribute('aria-readonly', 'true');
      else c.removeAttribute('aria-readonly');
      if (col.id === SELECT_COLUMN) {
        drawCheck(c, msgs.selectRow, picked(row.id));
        continue;
      }
      if (col.id === DETAIL_COLUMN) {
        drawOpen(c, row.id, record, isPinned(i));
        continue;
      }
      if (col.id === MOVE_COLUMN) {
        drawGrip(c, record, locked, isPinned(i));
        continue;
      }
      if (d === editCol && session) {
        // The editor stays put; its cell's content is redrawn when the session ends.
        const from = session.wrap.parentElement;
        if (from !== c) {
          from?.removeAttribute('data-editing');
          c.dataset.editing = '';
          c.append(session.wrap);
        }
        continue;
      }
      // A recycled cell that held the editor before a re-sort.
      if (c.hasAttribute('data-editing')) c.removeAttribute('data-editing');
      let target = c;
      if (d === lay.tree) {
        const parts = toggled.get(c)!;
        setToggle(parts.toggle, row.hasChildren ? row.expanded : null);
        c.style.paddingInlineStart = `${8 + (groupDepth + row.level) * INDENT_PX}px`;
        target = parts.label;
      } else if (col.wrap) target = textOf(c);
      // A wrapping cell writes into a text box of its own, and that box is what a measured row is measured by.
      if (col.wrap) watch(target, auto ? row.id : undefined);
      // Written every draw, so a recycled cell carries no mark of the row it showed before.
      const mark = hit?.includes(d) ? (d === now ? 'current' : '') : null;
      if (mark === null) c.removeAttribute('data-found');
      else if (c.getAttribute('data-found') !== mark) c.setAttribute('data-found', mark);
      const v = col.value(record);
      // Only a column with the hook writes the class, so one without it never carries a stale one.
      if (col.cellClass) {
        const cls = col.cellClass(v, record);
        const base = d === lay.tree ? 'fs-grid-cell fs-grid-tree' : 'fs-grid-cell';
        c.className = cls ? `${base} ${cls}` : base;
      }
      if (col.mount) bind(c, target, col.mount, row.id, record, v);
      else if (col.render) col.render(target, v, record);
      else setText(target === c ? textOf(c) : target, col.screen ? col.screen(v) : col.format ? col.format(v, record) : text(v));
      if (!cellSel) continue;
      drawRangeCell(c, i, d);
      if (fill?.bottom === i && fill.right === d) c.append(fillHandle);
      else if (fillHandle.parentElement === c) fillHandle.remove();
    }
  };

  /** Range mode: a row that has not arrived. Busy while its block loads; the block's error and a retry once it failed. */
  const drawPending = (slot: Slot, i: number, active: boolean): void => {
    const { el } = slot;
    const g = wideCell(slot);
    g.tabIndex = active ? 0 : -1;
    g.style.paddingInlineStart = '8px';
    const parts = toggled.get(g)!;
    setToggle(parts.toggle, null);
    const error = errorAt(i);
    if (error === undefined) {
      delete g.dataset.error;
      setText(parts.label, msgs.loading);
      el.setAttribute('aria-busy', 'true');
    } else {
      const note = msgs.loadError(message(error));
      // Kept across redraws: focusing the cell on the press redraws it, and a new button would lose the click.
      if (g.dataset.error !== note) {
        g.dataset.error = note;
        const retry = doc.createElement('button');
        retry.type = 'button';
        retry.className = 'fs-btn fs-grid-retry';
        retry.dataset.variant = 'outline';
        retry.dataset.size = 'xs';
        retry.tabIndex = -1;
        retry.textContent = msgs.retry;
        parts.label.replaceChildren(note, retry);
      }
      el.removeAttribute('aria-busy');
    }
    el.removeAttribute('aria-level');
    el.removeAttribute('aria-expanded');
    el.removeAttribute('aria-selected');
  };

  const draw = (slot: Slot, i: number): void => {
    slot.stamp = stamp;
    const row = derived.rows[i];
    // `top`, not a transform: a transformed row is a stacking context, which paints later rows'
    // unpinned cells after this row's sticky cells and makes Chrome composite them as overlapping.
    slot.el.style.top = `${bodyTop(i)}px`;
    slot.el.style.height = heights ? `${rowSize(i) - detailSize(i)}px` : '';
    slot.el.setAttribute('aria-rowindex', String(ariaRow(i)));
    indexOfEl.set(slot.el, i);
    // Written every draw, so a recycled slot keeps no class of the row it showed before.
    const cls = row && !pivot ? rowClass?.(row, row.kind === 'record' ? source.get(row.id) : undefined) : undefined;
    slot.el.className = cls ? `fs-grid-row ${cls}` : 'fs-grid-row';
    if (!row) return drawPending(slot, i, i === focus.row);
    slot.el.removeAttribute('aria-busy');
    if (row.kind === 'group') drawGroup(slot, row, i === focus.row);
    else drawRecord(slot, row, i, i === focus.row);
  };

  const newSlot = (): Slot => {
    const el = doc.createElement('div');
    el.className = 'fs-grid-row';
    el.setAttribute('role', 'row');
    body.append(el);
    return { el, cells: new Map(), group: null, stamp: -1 };
  };

  const sticky = options.stickyGroups === true && !pivot;
  let spans: { readonly of: DerivedRows; readonly at: ReturnType<typeof groupSpans> } | null = null;
  const spansNow = (): ReturnType<typeof groupSpans> => (spans?.of === derived ? spans : (spans = { of: derived, at: groupSpans(derived.rows) })).at;
  /** The groups row `i` is in, itself when it is a group, outermost first: their rows, and where each ends. */
  const groupsOver = (i: number): readonly GroupSpan[] => {
    if (open) return (range?.branches?.groupsOver(toWhole(i)) ?? []).map((g) => ({ row: g.row - skipped, end: g.end - skipped }));
    const { own, outer, end } = spansNow();
    const out: GroupSpan[] = [];
    for (let g = own[i] ?? -1; g >= 0; g = outer[g] as number) out.unshift({ row: g, end: end[g] as number });
    return out;
  };
  /** The height the headers kept over row `i` take: one row for each group it is in. */
  const stuckOver = (i: number): number => (sticky && i >= 0 ? rh * groupsOver(i).filter((g) => g.row !== i).length : 0);
  const stuckNow = (): typeof stuck => {
    const out: { row: number; push: number }[] = [];
    if (!sticky || derived.rows.length <= pt + pb) return out;
    const y = rowPos() + pinnedTop();
    for (let at = y; ; at += rh) {
      const g = groupsOver(rowAt(at))[out.length];
      // A server's group row can have left the window; there is no header to draw then.
      if (!g || rowTop(g.row) >= at || derived.rows[g.row]?.kind !== 'group') break;
      out.push({ row: g.row, push: Math.min(0, rowTop(g.end) - at - rh) });
    }
    return out;
  };
  const drawStuck = (): void => {
    if (!sticky) return;
    stuck = stuckNow();
    stuck.forEach(({ row, push }, d) => {
      let s = stuckRows[d];
      if (!s) {
        const el = doc.createElement('div');
        el.setAttribute('role', 'row');
        stuckBox.append(el);
        stuckRows.push((s = { el, cells: new Map(), group: null, stamp: -1 }));
      }
      s.el.hidden = false;
      s.el.style.top = `${d * rh + push}px`;
      s.el.style.zIndex = String(-d);
      if (s.stamp === stamp && s.el.dataset.row === String(row)) return;
      s.stamp = stamp;
      s.el.dataset.row = String(row);
      const r = derived.rows[row] as Extract<Row, { kind: 'group' }>;
      const cls = rowClass?.(r, undefined);
      s.el.className = cls ? `fs-grid-row ${cls}` : 'fs-grid-row';
      drawGroup(s, r, false);
    });
    for (const s of stuckRows.slice(stuck.length)) s.el.hidden = true;
  };

  /** Whether the cell of row `i` is one with the cell over it: the same value in the next row, with nothing drawn between. */
  const joins = (i: number, d: number): boolean => {
    const [a, b] = [derived.rows[i - 1], derived.rows[i]];
    if (a?.kind !== 'record' || b?.kind !== 'record' || isPinned(i) || isPinned(i - 1) || detailSize(i - 1) > 0) return false;
    const value = (lay.cols[d] as Column<R>).value;
    const v = value(source.get(b.id) as R);
    return v !== null && v !== '' && sameValue(value(source.get(a.id) as R), v);
  };
  /**
   * Marks the cells of `merge` columns: no line between equal ones, and the text in the first alone. Of a run that
   * starts above the view the text stands in the first row that shows whole, so it follows every scroll.
   */
  const drawMerged = (): void => {
    const cols = pivot ? [] : lay.cols.flatMap((c, d) => (c.merge && !(isTree() && d === lay.tree) ? [d] : []));
    if (!cols.length) return;
    const y = rowPos() + pinnedTop() + stuck.length * rh;
    const top = rowAt(y);
    const cut = rowTop(top) < y;
    for (const [i, s] of mounted)
      for (const d of cols) {
        const c = s.cells.get(d);
        if (!c) continue;
        const next = joins(i + 1, d);
        c.toggleAttribute('data-merge-next', next);
        c.toggleAttribute('data-merge-under', i === top ? cut && next : joins(i, d) && !(i === top + 1 && cut));
      }
  };

  /** Mounted rows and drawn details in display order. */
  const withDetails = (rows: readonly number[]): Element[] =>
    [
      ...rows.map((i) => [i, (mounted.get(i) as Slot).el] as const),
      ...openAt.flatMap((i) => {
        const d = details.get((derived.rows[i] as Extract<Row, { kind: 'record' }>).id);
        return d ? [[i + 0.5, d.el] as const] : [];
      }),
    ]
      .sort((a, b) => a[0] - b[0])
      .map(([, el]) => el);

  /** Mounts the row window plus the focused row; draws rows that are new or stale. */
  const render = (): void => {
    if (range) {
      const shown = rowAxis.range();
      // A page past the rows received so far asks for the next ones, until it is reached or the server has no more.
      range.win.show(Math.max(0, Math.min(shown.start + skipped, whole.rows.length - 1)), Math.min(shown.end + skipped, whole.rows.length));
    }
    const n = derived.rows.length;
    const want = lay.cols.length ? mountIndices(rowAxis.range(), [...Array.from({ length: pt }, (_, i) => i), ...Array.from({ length: pb }, (_, i) => n - pb + i), focus.row < n ? focus.row : -1, editAt().row]) : [];
    const keep = new Set(want);
    for (const [i, s] of mounted) {
      if (keep.has(i)) continue;
      mounted.delete(i);
      s.el.hidden = true;
      for (const c of s.cells.values()) {
        c.tabIndex = -1;
        release(c);
      }
      if (s.group) s.group.tabIndex = -1;
      spare.push(s);
    }
    for (const i of want) {
      let s = mounted.get(i);
      if (s && s.stamp === stamp) continue;
      if (!s) {
        s = spare.pop() ?? newSlot();
        s.el.hidden = false;
        mounted.set(i, s);
      }
      // A row that stays pinned, or that never was, stays where it is: moving it takes the focus off it.
      const host = i < pt ? pinTop : i >= n - pb ? pinBottom : body;
      if (s.el.parentElement !== host) host.append(s.el);
      draw(s, i);
    }
    // The page order is the screen order, after a scroll recycled the elements out of it (WCAG 1.3.2). `want` is
    // in index order, which is top to bottom; over the cap a row mounted outside the window is drawn above the
    // body (bodyTop), so it comes first.
    const win = capped() ? rowAxis.range() : null;
    const rows = want.filter((i) => !isPinned(i));
    const fresh = drawDetails(rows);
    const order: Element[] = [pinTop];
    if (win) for (const i of rows) if (i < win.start || i >= win.end) order.push((mounted.get(i) as Slot).el);
    for (const i of rows) if (!win || (i >= win.start && i < win.end)) order.push((mounted.get(i) as Slot).el);
    if (openAt.length) placeInOrder([pinTop, ...withDetails(rows), pinBottom], (el) => el.className === 'fs-grid-detail' && !fresh.has(el));
    else placeInOrder([...order, pinBottom]);
    for (const at of [want.slice(0, pt), want.slice(want.length - pb)]) placeInOrder(at.map((i) => (mounted.get(i) as Slot).el));
    drawStuck();
    drawMerged();
  };

  /** Reads scroll position and viewport size into the axes and re-renders when either window moved. */
  const sync = (): void => {
    // A scroll top the grid did not write is the reader's, and it ends whatever move the grid was making.
    if (grid.scrollTop !== wrote) goal = null;
    const rows0 = rowAxis.range();
    const cols0 = colAxis.range();
    const width = grid.clientWidth;
    if (width !== viewWidth) {
      grid.style.setProperty('--fs-grid-vw', `${(viewWidth = width)}px`);
      // The layout reads the width again and comes back here.
      if (width > 0 && !pivot && lay.cols.some((c) => c.flex)) return relayout();
    }
    const vh = rowViewport();
    // A hidden grid measures 0 for its scrollport and its scroll position. Reading either would put the cap at the
    // top and throw away the place the browser restores when the grid is shown again.
    if (shown()) {
      // A scrollport that changed size moves where the bar belongs; put the bar there before reading a step off it.
      if (vh !== rowAxis.viewport) {
        rowCap.resize(axisExtent(rowAxis.axis), capViewport());
        if (capped() && grid.scrollTop !== rowCap.element) scrollToY(rowCap.position);
      }
      rowCap.read(grid.scrollTop);
      // Over the cap the bar is moved back now and then, under rows that do not move with it. Under the cap the
      // element is the truth and the reading above already agreed with it, so nothing is ever written there.
      if (capped() && grid.scrollTop !== rowCap.element) scrollToY(rowCap.position);
    }
    rowAxis.setViewport(vh);
    colAxis.setViewport(width - lay.leftWidth - lay.rightWidth);
    rowAxis.setScroll(rowCap.position);
    repositionRows();
    colAxis.setScroll(scrollX());
    if (rowAxis.range() !== rows0) render();
    else {
      drawStuck();
      drawMerged();
    }
    if (colAxis.range() === cols0) return;
    drawHeaders();
    for (const [i, s] of mounted) {
      const row = derived.rows[i];
      if (row?.kind === 'record') drawRecord(s, row, i, i === focus.row, true);
    }
    drawMerged();
  };

  const cellAt = (f: CellFocus): HTMLElement | undefined => {
    if (f.row === HEAD) return headCells.get(f.col);
    if (f.row === (over ? -1 : derived.rows.length)) return footCells.get(f.col);
    if (f.row < 0) return filterCells.get(f.col);
    const s = mounted.get(f.row);
    return s?.group ?? s?.cells.get(f.col);
  };

  /** The one place focus changes. Clamps to the grid and fires onFocusChange when the cell, its row, or its column changed. */
  const commitFocus = (next: CellFocus): void => {
    const row = Math.min(Math.max(next.row, HEAD), derived.rows.length - 1 + foot);
    const col = Math.min(Math.max(next.col, 0), Math.max(0, lay.cols.length - 1));
    const data = derived.rows[row];
    const id = lay.cols[col]?.id;
    const changed = row !== focus.row || col !== focus.col || !sameRow(data, focusRow) || id !== focusId;
    // Any other move ends the page the opposite page key would undo; the page handler sets it again right after.
    paged = null;
    focus = { row, col };
    focusRow = data;
    focusId = id;
    if (resizing && (row !== HEAD || id !== resizing.id)) resizing = null;
    if (changed && live && id !== undefined) options.onFocusChange?.({ row, col, data: data ?? null });
  };

  /** The innermost focused element, inside a web component too: whether that takes text decides who copies and pastes. */
  const focused = (): Element | null => {
    let el = activeIn(grid);
    for (let inner; el?.shadowRoot && (inner = activeIn(el.shadowRoot)); ) el = inner;
    return el;
  };

  /** The grid's focused element before a rebuild. */
  const focusedIn = (): Element | null => {
    const a = focused();
    return a && grid.contains(a) ? a : null;
  };
  /** After a rebuild, puts DOM focus back on the active cell unless a still-mounted filter editor has it. A cell editor that was moved with its cell gets focus back. */
  const restoreFocus = (had: Element | null): void => {
    if (had && detailOf(had)) {
      if (focused() !== had) (had as HTMLElement).focus({ preventScroll: true });
      return;
    }
    if (had?.isConnected && session?.wrap.contains(had)) {
      if (focused() !== had) (had as HTMLElement).focus({ preventScroll: true });
      return;
    }
    if (!had || (had.isConnected && had !== grid && !had.classList.contains('fs-grid-cell'))) return;
    (cellAt(focus) ?? grid).focus({ preventScroll: true });
  };

  const reveal = (f: CellFocus): void => {
    goal = f;
    if (f.row >= 0 && f.row < derived.rows.length && !isPinned(f.row)) {
      const over = stuckOver(f.row);
      const y = rowTop(f.row) - pinnedTop() - over;
      const h = rowSize(f.row) - detailSize(f.row) + over;
      const vh = rowAxis.viewport - pinnedTop() - pinnedBottom();
      const at = rowPos();
      // A row taller than the viewport shows its top: there is no scroll position that shows all of it.
      if (y < at || h > vh) scrollToY(y);
      else if (y + h > at + vh) scrollToY(y + h - vh);
    }
    if (isCenter(f.col) && derived.rows[f.row]?.kind !== 'group') {
      const x = itemStart(lay.center, f.col - lay.left);
      const w = lay.widths[f.col] as number;
      const vw = colAxis.viewport;
      if (x < scrollX()) scrollToX(x);
      else if (x + w > scrollX() + vw) scrollToX(x + w - vw);
    }
    sync();
  };

  /** `move`: scroll the cell into view and give it DOM focus. `take`: take DOM focus, by default with `move`. */
  const setFocus = (next: CellFocus, move: boolean, take = move): void => {
    if (!lay.cols.length) return;
    const prev = focus.row;
    commitFocus(next);
    if (move) reveal(focus);
    render();
    drawHeaders();
    for (const i of new Set([prev, focus.row])) {
      const s = mounted.get(i);
      if (s) draw(s, i);
    }
    if (take) cellAt(focus)?.focus({ preventScroll: true });
  };

  /**
   * Lays the rows out again over the same rows, after only their heights changed, and keeps the view still: the row
   * the reader is looking at stays under the same pixel, or the cell a move is heading for is shown again.
   */
  const relayoutRows = (): void => {
    const at = rowPos();
    const hold = goal ? -1 : rowAt(at + pinnedTop());
    const offset = hold < 0 ? 0 : at + pinnedTop() - rowTop(hold);
    rowAxis.setAxis(buildRowAxis(derived.rows.length));
    sizeBody();
    stamp++;
    if (goal) reveal(goal);
    else if (hold >= 0 && rowTop(hold) + offset - pinnedTop() !== rowCap.position) scrollToY(rowTop(hold) + offset - pinnedTop());
    sync();
    render();
  };

  /**
   * Content heights of the wrapping cells on screen, by cell text box. A recycled box is observed again, so its size
   * is reported even when the new record needs the same height as the old one.
   */
  const gauged = new Map<HTMLElement, { id: Id; h: number }>();
  /** Set while a frame is booked to take the sizes that came in. */
  let framed = 0;
  /** Moves the sizes reported since the last frame into `measured`. True when any row changed height. */
  const collect = (): boolean => {
    const tall = new Map<Id, number>();
    // A row put aside keeps its boxes, and their last size would hold a record that has since shrunk at its old height.
    for (const [el, g] of gauged) if (el.closest('.fs-grid-row:not([hidden])')) tall.set(g.id, Math.max(tall.get(g.id) ?? 0, g.h));
    let changed = false;
    for (const [id, h] of tall) {
      if (measured.get(id) === h) continue;
      measured.set(id, h);
      changed = true;
    }
    return changed;
  };
  /**
   * One ResizeObserver for every measured cell, for the first size as well as later changes. The axis is rebuilt on
   * the next frame, not here: a rebuild inside the delivery would resize the cells again and the browser would report
   * an observer loop.
   */
  const gauge = new ResizeObserver((entries) => {
    for (const e of entries) {
      const g = gauged.get(e.target as HTMLElement);
      if (!g) continue;
      const box = e.borderBoxSize[0];
      const h = box ? box.blockSize : e.contentRect.height;
      // A slot scrolled out of the window is hidden and reports nothing; its record keeps the height it was measured at.
      if (!h) continue;
      // The cell's bottom border sits outside the text box, so a row needs one px more than the box reports.
      g.h = Math.min(Math.max(Math.ceil(h) + 1, rh), MAX_ROW_PX);
    }
    if (!framed) framed = requestAnimationFrame(() => {
      framed = 0;
      if (!destroyed && collect()) relayoutRows();
    });
  });
  /** The details' own heights. Read on the next frame, for the reason above. */
  const detailGauge = new ResizeObserver((entries) => {
    let changed = false;
    for (const e of entries) {
      const id = idOfDetail(e.target.parentElement as Element);
      const h = Math.ceil(e.borderBoxSize[0]?.blockSize ?? e.contentRect.height);
      if (id === undefined || !h || detailHeights.get(id) === h) continue;
      detailHeights.set(id, h);
      changed = true;
    }
    if (changed) requestAnimationFrame(() => void (destroyed || relayoutRows()));
  });
  /** Starts measuring `el` for `id`, or stops when `id` is undefined. */
  const watch = (el: HTMLElement, id?: Id): void => {
    if (gauged.has(el)) {
      gauge.unobserve(el);
      gauged.delete(el);
    }
    if (id === undefined) return;
    // Seeded with the height the record was last measured at, not the plain one: the observer's first report comes a
    // frame later, and a rebuild in between would shrink the row and move every row under it for that frame.
    gauged.set(el, { id, h: measured.get(id) ?? rh });
    gauge.observe(el, { box: 'border-box' });
  };
  /**
   * The title row's height, from the label boxes of the mounted titles. Called after every header draw, which is
   * also after every layout, so a column made narrower or wider is taken at its new width. The reading is the box
   * the browser laid out, so it costs a layout; the header is drawn far less often than the rows are.
   */
  const measureHead = (): void => {
    let tallest = rh;
    for (const c of headCells.values()) {
      const label = c.querySelector<HTMLElement>('.fs-grid-label');
      // The cell centres its children rather than stretching them, so the label box is exactly as tall as the
      // lines it holds and its padding: it grows and shrinks with the text. The cell's bottom border sits
      // outside it, hence the one px. A select-all column has a checkbox and no label.
      if (label) tallest = Math.max(tallest, label.offsetHeight + 1);
    }
    const next = Math.min(tallest, MAX_ROW_PX);
    if (next === headRowH) return;
    headRowH = next;
    grid.style.setProperty('--fs-grid-head-h', `${headRowH}px`);
    placeHeads();
    // The body starts lower, so the scrollport is shorter and the rows that fit in it change.
    sync();
  };

  /**
   * After a layout: every cell element is new, so every measurement starts again. Heights taken at another column
   * width stay as the estimate until their row is seen again, which keeps the body from collapsing to the minimum and
   * back on a width drag; `collect` lowers a row as soon as its cells report. With no wrapping column left, no report
   * can lower anything, so the heights go at once.
   */
  const remeasureCells = (): void => {
    gauge.disconnect();
    gauged.clear();
    wrapCols = heights ? lay.cols.flatMap((c, d) => (c.wrap && isCenter(d) ? [d] : [])) : [];
    if ((heights && lay.cols.some((c) => c.wrap)) || !measured.size) return;
    measured.clear();
    rowAxis.setAxis(buildRowAxis(derived.rows.length));
    sizeBody();
  };
  /** True while row `i`'s height comes from its content. */
  const autoRow = (row: Row | undefined): boolean => {
    if (!heights || row?.kind !== 'record') return false;
    return heights === 'auto' || heights(source.get(row.id) as R) === 'auto';
  };
  /**
   * How many rows PageUp and PageDown move: those a viewport height away from the focused row in that direction, and
   * never fewer than one. On a fixed axis that is the rows that fit in the viewport, as it always was. No count over
   * rows of different heights is its own inverse, so a page back over the page just made is written as that page: the
   * pair comes back to the row it started on even though the rows between were measured on the way.
   */
  const pageRows = (key: NavKey): number => {
    const vh = rowAxis.viewport - pinnedTop() - pinnedBottom() - stuckOver(focus.row);
    if (rowAxis.axis.kind === 'fixed') return Math.floor(vh / rh);
    const i = Math.min(Math.max(focus.row, 0), Math.max(derived.rows.length - 1, 0));
    if (paged && paged.to === i && (key === 'PageUp') === paged.to > paged.from) return Math.max(1, Math.abs(i - paged.from));
    return Math.max(1, Math.abs(rowAt(rowTop(i) + (key === 'PageUp' ? -vh : vh)) - i));
  };

  /** Display index of a row from an earlier derivation: the same record, or the group with the same key. */
  const indexOfRow = (row: Row): number => (row.kind === 'record' ? derived.indexOf(row.id) : range?.branches ? toPage(range.branches.indexOfGroup(row.key)) : derived.rows.findIndex((r) => r.kind === 'group' && r.key === row.key));

  /** The part of a query that decides which records answer it: the sort orders the same ones, so it is left out. */
  const rowsKeyOf = (q: ServerQuery): string => JSON.stringify([q.filters, q.where ?? null, q.search ?? '', q.zone]);

  /**
   * Range mode: the rows of the server window for the current sort and filters. A new query opens a new window, asked
   * for from row 0, so the grid scrolls back to the top.
   */
  const rangeRows = (rows: NonNullable<typeof open>): DerivedRows => {
    const q: ServerQuery = { sort: state.sort, filters: state.filters, zone, ...(state.where && { where: state.where }), ...(search && { search: search.words.join(' ') }), ...(state.group?.length && { group: groupItems(state.group, groupText) }), ...(query.parent && support?.tree && { tree: true }) };
    const key = JSON.stringify(q);
    if (range?.key !== key) {
      if (range) {
        range.stop();
        scrollToY(0);
        rowAxis.setScroll(0);
      }
      const has = (id: Id): boolean => source.get(id) !== undefined;
      const branches = branched() ? openBranches(rows, q, has, () => refresh()) : null;
      const one = branches ? null : rows(q);
      const win = (branches?.win ?? one)!;
      const unsubscribe = one?.subscribe(refresh);
      range = {
        key,
        rowsKey: rowsKeyOf(q),
        query: q,
        win,
        branches,
        view: branches ? { rows: lazyRows(() => win.length, branches.rowAt), indexOf: branches.indexOf } : windowRows(one!, has),
        stop() {
          unsubscribe?.();
          win.dispose();
        },
      };
    }
    range.branches?.layout(query.expandedGroups, query.expanded);
    return { ...range.view, count: range.win.length, totals: {} };
  };

  /** Range mode: how many records the query answers with, or -1 while the server has not said. */
  const serverCount = (): number => (range?.branches ? range.branches.records() : range?.win.counted ? range.win.length : -1);
  /** The server aggregates shown (in range mode the window's totals) came before the user's latest edit. */
  const staleShown = (): boolean => (open ? range?.win.totalsStale === true : connection?.aggregates !== undefined && connection.aggregatesStale) && lay.cols.some((c) => c.agg);
  /**
   * `aria-rowcount`: -1 while the server has not said how many rows its query answers with, which is what the
   * attribute is for. In range mode the window's length is one empty block more than the rows received until then,
   * and a reader told that number reads it as the end of the table.
   */
  const rowCount = (): string => (range && !range.win.counted ? '-1' : String(whole.rows.length + openAt.length + top + foot));

  /**
   * 1 while a visible column has an aggregate and the summary row shows (in range mode, once the server sent totals), or
   * while a pivot shows its total line there, else 0.
   */
  const footOf = (): number => (pivot ? (!refused && pview?.total ? 1 : 0) : lay.cols.some((c) => c.agg) && (!open || range?.win.totals !== undefined) ? 1 : 0);

  /** The pivot's status text, in place of the table or, while loading again or stale, above it. */
  const NOTES: Readonly<Record<PivotRefused | 'stale', (error: unknown) => string>> = {
    'too-large': () => msgs.pivotTooLarge(new Intl.NumberFormat(options.locale).format(MAX_CELLS)),
    'partial-data': () => msgs.pivotPartialData,
    failed: (error) => msgs.pivotFailed(error),
    loading: () => msgs.loading,
    stale: () => msgs.pivotStale,
  };

  const ask = (request: Omit<PivotRequest, 'signal'>, key: string): void => {
    asked?.stop.abort();
    const a: NonNullable<typeof asked> = { key, stop: new AbortController(), requested: false, stale: false };
    asked = a;
    const { signal } = a.stop;
    (connection?.ready ?? Promise.resolve())
      .then(() => {
        if (signal.aborted) return null;
        a.requested = true;
        return loadComputed!({ ...request, signal });
      })
      .then(
        (result) => ({ result }),
        (error: unknown) => ({ error }),
      )
      .then((answer) => {
        if (signal.aborted || destroyed) return;
        a.answer = answer;
        refresh();
      });
  };

  /** What a pivot shows: the server's answer laid out, the local view, or why it shows neither. */
  const pivotShown = (p: NonNullable<typeof plan>, records: () => R[]): PivotView | PivotRefused => {
    const local = (): PivotView | 'partial-data' | 'too-large' => (connection && !connection.complete ? 'partial-data' : p.view(records(), state.filters));
    if (!loadComputed) return local();
    // A filter tree the server never declared cannot be sent: an adapter written before it would ignore the key and
    // compute over records the tree excludes. The grid treats that as the answer null, and computes what it can.
    if (state.where && refuseWhere(state.where, support)) {
      asked?.stop.abort();
      asked = null;
      return local();
    }
    const request = p.request(state.filters, state.where);
    if (request === 'too-large') {
      asked?.stop.abort();
      asked = null;
      return request;
    }
    const key = JSON.stringify(request);
    if (asked?.key !== key) ask(request, key);
    const answer = asked!.answer;
    if (!answer) return pview ?? 'loading';
    if ('error' in answer) return 'failed';
    if (!answer.result) return local();
    try {
      const shown = p.show(answer.result);
      if (shown !== 'too-large') sentView = shown;
      return shown;
    } catch (error) {
      asked!.answer = { error };
      return 'failed';
    }
  };

  /** A pivot's rows: its view of the records past the filters, or none while it shows why not. */
  const pivotRows = (p: NonNullable<typeof plan>): DerivedRows => {
    let count = 0;
    const records = (): R[] => {
      const keep = queryOf(defs, state, query, zone).filter;
      const out: R[] = [];
      for (const id of options.source.ids()) {
        const r = options.source.get(id);
        if (r !== undefined && (!keep || keep(r))) out.push(r);
      }
      count = out.length;
      return out;
    };
    const view = pivotShown(p, records);
    const answer = asked?.answer;
    const pending = asked !== null && !answer;
    refused = typeof view === 'string' ? view : null;
    const status = refused ?? (pending ? 'loading' : asked?.stale && answer && 'result' in answer && answer.result ? 'stale' : null);
    const note = status ? NOTES[status](answer && 'error' in answer ? answer.error : undefined) : '';
    grid.hidden = refused !== null;
    grid.toggleAttribute('aria-busy', pending);
    if (refusal) {
      refusal.hidden = !note;
      refusal.textContent = note;
    }
    if (again) {
      // Stays while a request is awaited, so that it keeps the focus of the key that pressed it, and while it has focus
      // over a grid that a null answer hid: a 'partial-data' refusal, or a local pivot refused as 'too-large'. The focus
      // has nowhere else to go, and a press asks the same request again. A refusal before any request never shows it.
      again.hidden = !(status === 'failed' || status === 'stale' || (!again.hidden && (pending || (refused !== null && asked !== null && focused() === again))));
      again.setAttribute('aria-disabled', String(pending));
    }
    if (typeof view === 'string') {
      lines = new Map();
      return { rows: [], count, totals: {}, indexOf: () => -1 };
    }
    if (wanted || view.key !== laid) state = view.settle(wanted ?? state);
    wanted = undefined;
    pview = view;
    lines = new Map(view.lines.map((l) => [l.id, l]));
    // Limit: a sort or a fold derives the pivot again (10,000 records about 3 ms); keep the view per records and
    // filters if a large store makes header clicks lag.
    // The lines as a tree of records: the grid's sort orders siblings, and `query.collapsed` folds subtotal lines.
    const tree: RowQuery<PivotLine> = { ...queryOf(view.columns, state, {}, zone), parent: (l) => l.parent, ...(query.collapsed && { collapsed: query.collapsed }) };
    return { ...deriveRows({ ids: () => [...lines.keys()], get: (id) => lines.get(id) }, tree), count, totals: {} };
  };

  /** The derived rows with the server's aggregates in place of their own, once the server sent some. */
  const withServer = (d: DerivedRows): DerivedRows => {
    if (open) return range?.win.totals ? { ...d, totals: range.win.totals } : d;
    const agg = connection?.aggregates;
    if (!agg) return d;
    // The server's groups are those of the app's own levels: the same key under levels the user chose is another group.
    const groups = state.group?.length ? {} : (agg.groups ?? {});
    const rows = groupBy?.length ? d.rows.map((r) => (r.kind === 'group' ? { ...r, aggregates: groups[r.key] ?? {} } : r)) : d.rows;
    return { ...d, totals: agg.totals ?? {}, rows };
  };

  /** `local` as the grid lays it out: with the server's aggregates, and the pinned records at the two ends. */
  const laidOut = (): DerivedRows => {
    const d = withServer(local);
    whole = d;
    if (!pivot && !open) {
      const p = placeRows(d, pins, (id) => source.get(id) !== undefined);
      pt = p.top;
      pb = p.bottom;
      whole = p.rows;
    }
    skipped = 0;
    return paging ? onPage(whole, paging) : whole;
  };
  /** The rows of one page, with the pinned ones at its ends. A page past the last gives the last. */
  const onPage = (d: DerivedRows, { page, size }: GridPage): DerivedRows => {
    const { win, branches } = range ?? {};
    const len = d.rows.length;
    tops = !win ? topRows(d.rows, pt, len - pb) : (branches?.tops ?? { total: win.length, counted: win.counted, at: (k) => Math.min(k, win.length), of: (i) => i });
    // A full load on its way: the page asked for waits for its records.
    const empty = !win && !tops.total && connection?.complete === false;
    if (tops.counted && !empty && (page - 1) * size >= tops.total) paging = { page: (page = Math.max(1, Math.ceil(tops.total / size))), size };
    const from = tops.at((page - 1) * size);
    // Before the server has said how many rows there are, a page past those received holds one row that loads.
    const to = Math.max(tops.at(page * size), tops.counted ? 0 : from + 1);
    skipped = from - pt;
    const n = to - from + pt + pb;
    const rows = open ? lazyRows(() => n, (i) => d.rows[i + from]) : [...d.rows.slice(0, pt), ...d.rows.slice(from, to), ...d.rows.slice(len - pb)];
    return { ...d, rows, indexOf: (id) => toPage(d.indexOf(id), n) };
  };
  const pageInfo = (): GridPageInfo | null => (paging && tops ? { ...paging, pages: Math.max(1, Math.ceil(tops.total / paging.size)), total: tops.total } : null);
  const reportPage = (): void => {
    const info = pageInfo();
    const now = JSON.stringify(info);
    if (!info || destroyed || now === told) return;
    told = now;
    options.onPageChange?.(info);
  };
  const turnTo = (next: GridPage | null): void => {
    if (session) commitEdit(null);
    paging = next;
    if (focus.row >= 0 && focus.row < derived.rows.length) {
      focus = { row: pt, col: focus.col };
      focusRow = undefined;
    }
    goal = null;
    scrollToY(0);
    rowAxis.setScroll(0);
    refresh();
  };
  /** Display index of row `w` of all pages, after turning to its page. */
  const bring = (w: number): number => {
    if (paging && tops && w >= 0 && toPage(w) < 0) turnTo({ ...paging, page: Math.floor(tops.of(w) / paging.size) + 1 });
    return toPage(w);
  };

  /** Shows new server aggregates on the rows as derived. */
  const reaggregate = (): void => {
    derived = laidOut();
    stamp++;
    render();
    drawHeaders();
    if (live) options.onRowsChange?.(derived);
  };

  /** Re-derives rows after a data, query, sort, or filter change and keeps focus on the same row when it is still shown. */
  const refresh = (): void => {
    const had = focusedIn();
    const onAgain = again !== null && focused() === again;
    const onFoot = foot === 1 && focus.row === derived.rows.length;
    // A pivot whose columns change lays out again and takes the row now at the focused index, so follow the row focused before.
    const was = focusRow;
    groupBy = levelsNow();
    const asks = JSON.stringify([state.sort, state.filters, state.where, state.group, search?.filter ? search.words : null]);
    if (paging && paging.page > 1 && shape !== undefined && asks !== shape) {
      paging = { ...paging, page: 1 };
      scrollToY(0);
      rowAxis.setScroll(0);
    }
    shape = asks;
    if (plan) local = pivotRows(plan);
    else if (open) local = rangeRows(open);
    else {
      derivedQuery = { ...queryOf(defs, state, query, zone), ...(groupBy && { groupBy }) };
      if (connection?.aggregates) derivedQuery = { ...derivedQuery, aggregates: [] };
      // The search narrows the rows on top of the filters, as a fifth AND; `filter: false` only marks and finds.
      if (finder && search?.filter) {
        const own = derivedQuery.filter;
        const hit = finder.match;
        derivedQuery = { ...derivedQuery, filter: own ? (r: R) => own(r) && hit(r) : hit };
      }
      local = deriveRows(ordered(), derivedQuery);
    }
    derived = laidOut();
    if (pview && pview.key !== laid) relayout();
    if (filling && !(sameRow(derived.rows[filling.from.top], filling.top) && sameRow(derived.rows[filling.from.bottom], filling.bottom))) cancelFill(false);
    placeFoot();
    const clipped = clipSelection(sel, (id) => source.get(id) !== undefined, (id) => defs.some((c) => c.id === id));
    // What this refresh changes in the selection, reported once at the end of it.
    let dropped: GridSelection | GridQuerySelection | null = null;
    if (clipped !== sel) {
      dropped = all ? { all, anchor: clipped.anchor, ranges: clipped.ranges } : clipped;
      if (!controlled) adopt(dropped);
    }
    // A query selection holds the records of one query, so it is weighed against the window whenever that is another
    // one: another filter, tree or search answers with other records and takes it away; another sort answers with the
    // same ones and keeps it, carrying the query the app now sends. The selection the grid was made with is weighed
    // here too, since the window opens after the option is read.
    if (all && range && checked !== range.query) {
      checked = range.query;
      if (all.query !== range.query) {
        const kept = rowsKeyOf(all.query) === range.rowsKey;
        dropped = kept
          ? { all: { query: range.query, except: all.except }, anchor: clipped.anchor, ranges: clipped.ranges }
          : { rows: [], anchor: null, ranges: clipped.ranges };
        if (!controlled) adopt(dropped);
        // A resort holds the same records, so it says nothing; a query that answers with others took the selection away.
        if (!controlled && !kept) announce(msgs.rowsSelected(0));
      }
    }
    measure();
    checkEdit();
    const n = derived.rows.length;
    let row = focus.row;
    if (onFoot) row = n;
    else if (row >= 0) {
      const at = was ? indexOfRow(was) : -1;
      row = at >= 0 ? at : Math.min(row, n - 1);
    }
    grid.setAttribute('role', isTree() ? 'treegrid' : 'grid');
    rowAxis.setAxis(buildRowAxis(n));
    grid.setAttribute('aria-rowcount', rowCount());
    sizeBody();
    rowAxis.setViewport(rowViewport());
    stamp++;
    commitFocus({ row, col: focus.col });
    render();
    drawHeaders();
    restoreFocus(onAgain && again!.hidden ? grid : had);
    // Range mode counts once the server has given a count, so a search is not announced with the empty block the
    // window pads itself with until then.
    if (search?.filter && live) {
      const rows = open ? serverCount() : derived.count;
      if (rows >= 0 && rows !== saidRows) announce(msgs.rowsFound((saidRows = rows)));
    }
    if (live) options.onRowsChange?.(derived);
    // Reported last: the handler can read or set the grid, which by now draws the rows it answers with.
    if (dropped) options.onSelectionChange?.(dropped);
    if (live) reportPage();
  };

  /** Rebuilds every cell after the visible columns, their order, widths, or sides changed. Focus follows its column id. */
  const relayout = (): void => {
    const had = focusedIn();
    const prevCol = focus.col;
    lay = layoutNow();
    refreshFinder();
    laid = pview?.key ?? '';
    if (pivot) placed = pview?.place((id) => lay.index.get(id) ?? -1, lay.left, lay.right) ?? [];
    else {
      // The rows the definitions ask for, so hiding the last named column of a level leaves its row blank, not gone:
      // the header keeps its height while columns come and go.
      setBandRows(bandDepth(defs));
      placed = bandsOf(lay.cols, lay.left, lay.right, bands);
    }
    placeFoot();
    grid.setAttribute('aria-rowcount', rowCount());
    cancelFill(false);
    measure();
    remeasureCells();
    checkEdit();
    releaseAll();
    for (const s of [...mounted.values(), ...spare]) s.el.remove();
    mounted.clear();
    spare.length = 0;
    for (const c of [...headCells.values(), ...filterCells.values(), ...footCells.values(), ...bandCells.flatMap((m) => [...m.values()])]) c.remove();
    headCells.clear();
    headGauge.disconnect();
    filterCells.clear();
    footCells.clear();
    for (const m of bandCells) m.clear();
    if (pivot || bands) grid.style.setProperty('--fs-grid-lw', `${lay.leftWidth}px`);
    grid.setAttribute('aria-colcount', String(lay.cols.length));
    grid.style.setProperty('--fs-grid-w', `${lay.leftWidth + axisExtent(lay.center) + lay.rightWidth}px`);
    // With no cells to rove to, the scroll container itself keeps the tab stop.
    grid.tabIndex = lay.cols.length ? -1 : 0;
    colAxis.setAxis(lay.center);
    const at = lay.cols.findIndex((c) => c.id === focusId);
    stamp++;
    commitFocus({ row: focus.row, col: at >= 0 ? at : prevCol });
    sync();
    drawHeaders();
    render();
    restoreFocus(had);
  };

  /** Applies a user edit of the column state and announces it. */
  const commit = (next: ColumnState): void => {
    if (next === state) return;
    const prev = state;
    state = pview ? pview.settle(next) : next;
    const columns = next.columns !== prev.columns;
    if (columns) relayout();
    // Hiding or showing a column changes which records the search matches, so a filtering search derives again.
    if (next.sort !== prev.sort || next.filters !== prev.filters || next.where !== prev.where || next.group !== prev.group || (columns && search?.filter)) refresh();
    else drawHeaders();
    options.onColumnStateChange?.(state);
  };

  const toggle = (i: number): void => {
    const row = derived.rows[i];
    // The server's rows start closed, as those of a query that names the open ones do.
    if (row?.kind === 'group') query = open || query.expandedGroups ? { ...query, expandedGroups: flip(query.expandedGroups, row.key) } : { ...query, collapsedGroups: flip(query.collapsedGroups, row.key) };
    else if (row?.hasChildren) query = !pivot && (open || query.expanded) ? { ...query, expanded: flip(query.expanded, row.id) } : { ...query, collapsed: flip(query.collapsed, row.id) };
    else return;
    refresh();
    options.onQueryChange?.(query);
  };

  const announce = (message: string): void => {
    if (message) sayIn(liveRegion, message);
  };
  /** The text for a write that threw: `writeFailed`, or the time editor's `ambiguousTime` for a time a field refused. */
  const failed = (err: unknown): string =>
    err instanceof AmbiguousTimeError ? (options.timeMessages?.ambiguousTime ?? TIME_MESSAGES.ambiguousTime)(err.zone) : msgs.writeFailed(err);

  /**
   * Builds the finder for the search and the layout. The made text is indexed by display column and reads each
   * column's `screen`, `format` and `value`, so it stands only while the same column objects are shown in the same
   * order: a width drag, a resort, a pin and a new search text keep it. `setColumns` resolves every definition into a
   * new column, so it makes the text again even for a column that did not change; comparing the ids instead would
   * keep the text of a column whose `format` or `value` the app just replaced.
   */
  function refreshFinder(): void {
    if (!search) {
      cells = null;
      finder = null;
      searchCols = [];
      return;
    }
    const cols = lay.cols;
    if (!cells || cols.length !== searchCols.length || cols.some((c, d) => c !== searchCols[d])) {
      searchCols = cols;
      cells = cellText(cols);
    }
    finder = createFinder(cells, search.words);
  }

  /** Display row of the current match now, -1 when there is none. */
  function foundRow(): number {
    if (!found) return -1;
    const at = found.id === null ? toPage(found.row) : derived.indexOf(found.id);
    return at >= 0 && at < derived.rows.length ? at : -1;
  }

  /** The record's parent in the tree, or null. */
  const parentOf = (id: Id): Id | null => {
    const r = source.get(id);
    const p = r === undefined ? null : (query.parent?.(r) ?? null);
    return p !== null && source.get(p) !== undefined ? p : null;
  };

  /**
   * Matching rows in display order. Rows folded away are matches too, so while a tree or group row is collapsed the
   * rows are derived again with nothing folded: one derive per search, next to the cell text the search already made.
   */
  const matchRows = (): readonly Extract<Row, { kind: 'record' }>[] => {
    if (!finder || open) return [];
    if (matched?.of === derived) return matched.rows;
    const folded = (query.collapsed?.size ?? 0) > 0 || (query.collapsedGroups?.size ?? 0) > 0 || query.expanded !== undefined || query.expandedGroups !== undefined;
    const { collapsed: _c, collapsedGroups: _g, expanded: _e, expandedGroups: _x, ...flat } = derivedQuery;
    const all = folded ? deriveRows(ordered(), { ...flat, aggregates: [] }).rows : local.rows;
    // Filtering leaves only matches and the ancestors kept as context; without it every record is a row, so each is tested.
    const hit = finder.match;
    const rows = all.filter((r): r is Extract<Row, { kind: 'record' }> => r.kind === 'record' && (search?.filter ? !r.context : hit(source.get(r.id) as R)));
    matched = { of: derived, rows };
    return rows;
  };

  const foundNow = (): GridFound | null => {
    if (!finder) return null;
    if (open) return { at: foundRow() < 0 ? 0 : toWhole(foundRow()) + 1, count: whole.rows.length };
    const list = matchRows();
    const id = found?.id ?? null;
    return { at: id === null ? 0 : list.findIndex((r) => r.id === id) + 1, count: list.length };
  };

  /** What a message calls a record: the text of its tree column. */
  function nameOf(record: R): string {
    const col = defs.find((c) => c.id === treeId());
    return col ? screenText(col, col.value(record), record) : '';
  }

  const sorts = (): boolean => state.sort.length > 0 || (query.sort?.length ?? 0) > 0;
  /** Why no row can move at all now, as the text the reader hears: the place it would get does not show. */
  const heldStill = (): string | null => (sorts() ? msgs.moveSorted : state.group?.length ? msgs.moveGrouped : null);
  /** The records as `deriveRows` reads them: in the order the user gave them while nothing sorts them. */
  const ordered = (): RowSource<R> => {
    if (!ranking || sorts()) return source;
    const ids = rankedIds(source, ranking);
    return { ids: () => ids, get: (id) => source.get(id) };
  };

  /** The records a move of row `id` takes, in display order: the selected ones when it is one of them. A row goes along with a parent that moves. */
  const movedWith = (id: Id): readonly Id[] => {
    const ids = selRows.has(id) ? derived.rows.flatMap((r) => (r.kind === 'record' && selRows.has(r.id) ? [r.id] : [])) : [id];
    const set = new Set(ids);
    return ids.filter((x) => !within(parentOf(x), set));
  };
  /** Whether `id` or a parent above it is one of `ids`. */
  const within = (id: Id | null, ids: ReadonlySet<Id>): boolean => {
    const seen = new Set<Id>();
    for (let at = id; at !== null && !seen.has(at); at = parentOf(at)) {
      if (ids.has(at)) return true;
      seen.add(at);
    }
    return false;
  };
  const groupOf = (id: Id): string | null | undefined => {
    const row = whole.rows[whole.indexOf(id)];
    return row?.kind === 'record' ? row.group : undefined;
  };
  const pinnedId = (id: Id): boolean => {
    const w = whole.indexOf(id);
    return w < pt || w >= whole.rows.length - pb;
  };
  /** Why `ids` cannot go beside or into `target`, as the text the reader hears. Null when they can. */
  const refusesMove = (ids: readonly Id[], target: Id, place: RowPlace): string | null => {
    const still = heldStill();
    if (still !== null) return still;
    const parent = place === 'into' ? target : parentOf(target);
    /** A last child a shut parent hides stands where that parent does. */
    const at = parent !== null && whole.indexOf(target) < 0 ? parent : target;
    const may = (id: Id): boolean => {
      if (!source.transact || !writable(id) || groupOf(id) !== groupOf(at) || pinnedId(id) || pinnedId(at)) return false;
      if (parent === parentOf(id)) return true;
      return rowOrder?.parent !== undefined && query.parent !== undefined && rowOrder.canDrop?.({ record: source.get(id) as R, to: { parent } }) !== false;
    };
    return within(parent, new Set(ids)) || !ids.every(may) ? msgs.moveRefused : null;
  };

  /** Moves the records and says where they went. One transaction, so one undo step. */
  const moveRows = (ids: readonly Id[], target: Id, place: RowPlace): void => {
    const refusal = refusesMove(ids, target, place);
    if (refusal !== null) return announce(refusal);
    if (!ranking || ids.includes(target)) return;
    const plan = planRowMove(rankedIds(source, ranking), ids, target, place, parentOf, (id) => ranking.rank(source.get(id) as R), ranking.order);
    if (!plan) return;
    const moved = new Set(ids);
    const lead = ids[0] as Id;
    const name = nameOf(source.get(target) as R);
    try {
      source.transact?.((draft) => {
        for (const [id, rank] of plan.ranks) draft.update(id, (r) => ranking.place(r, rank, moved.has(id) && parentOf(id) !== plan.parent ? plan.parent : undefined));
      });
    } catch (err) {
      return announce(failed(err));
    }
    // A row that went into a shut one stays in view.
    const into = plan.parent === null ? -1 : derived.indexOf(plan.parent);
    const row = derived.rows[into];
    if (row?.kind === 'record' && row.hasChildren && !row.expanded) toggle(into);
    const at = bring(whole.indexOf(lead));
    if (at >= 0) setFocus({ row: at, col: focus.col }, true);
    announce(msgs.rowsMoved(ids.length, place, name));
  };

  /** The keyboard and menu moves of row `id`: up and down past a neighbor, out of the parent, into the row above. */
  const stepRow = (id: Id, to: 'up' | 'down' | 'out' | 'in'): void => {
    const still = heldStill();
    if (still !== null) return announce(still);
    const ids = movedWith(id);
    const [first, last] = [ids[0] as Id, ids.at(-1) as Id];
    const parent = parentOf(first);
    /** `id` and the rows around it that stay, among the children of its parent in its group. */
    const beside = (id: Id): Id[] => whole.rows.slice(pt, whole.rows.length - pb).flatMap((r) => (r.kind === 'record' && (r.id === id || !ids.includes(r.id)) && parentOf(r.id) === parentOf(id) && r.group === groupOf(id) ? [r.id] : []));
    const before = beside(first);
    const after = beside(last);
    const prev = before[before.indexOf(first) - 1];
    const next = after[after.indexOf(last) + 1];
    if (to === 'up' && prev !== undefined) moveRows(ids, prev, 'before');
    else if (to === 'down' && next !== undefined) moveRows(ids, next, 'after');
    else if (to === 'out' && parent !== null) moveRows(ids, parent, 'after');
    else if (to === 'in' && prev !== undefined && query.parent) {
      const child = (ranking ? rankedIds(source, ranking) : []).findLast((x) => parentOf(x) === prev && !ids.includes(x));
      if (child === undefined) moveRows(ids, prev, 'into');
      else moveRows(ids, child, 'after');
    }
  };

  /** Opens the collapsed rows that hide a match, so `findNext` can reach it. */
  const expandTo = (row: Extract<Row, { kind: 'record' }>): void => {
    let next = query;
    if (query.parent) {
      const above = new Set<Id>();
      for (let p = parentOf(row.id); p !== null && p !== row.id && !above.has(p); p = parentOf(p)) above.add(p);
      if (query.expanded) next = { ...next, expanded: new Set([...query.expanded, ...above]) };
      else if (query.collapsed?.size) next = { ...next, collapsed: new Set([...query.collapsed].filter((id) => !above.has(id))) };
    }
    if (row.group !== null) {
      // The row's group is the JSON path of its group values, and each prefix of it is a group row's key.
      const path = JSON.parse(row.group) as readonly unknown[];
      const above = new Set(path.map((_, n) => JSON.stringify(path.slice(0, n + 1))));
      if (query.expandedGroups) next = { ...next, expandedGroups: new Set([...query.expandedGroups, ...above]) };
      else if (query.collapsedGroups?.size) next = { ...next, collapsedGroups: new Set([...query.collapsedGroups].filter((key) => !above.has(key))) };
    }
    if (next === query) return;
    query = next;
    refresh();
    options.onQueryChange?.(query);
  };

  /** The column header and cell text the live region names for a match. */
  const foundCell = (row: number, col: number): [string, string] => {
    const r = derived.rows[row];
    const c = lay.cols[col];
    const record = r?.kind === 'record' ? source.get(r.id) : undefined;
    return [c?.header ?? '', c && record !== undefined ? screenText(c, c.value(record), record) : ''];
  };

  const findNext = (step: 1 | -1 = 1): boolean => {
    if (!finder) return false;
    let at: number;
    let id: Id | null = null;
    if (open) {
      const n = whole.rows.length;
      if (!n) {
        announce(msgs.found(null, '', ''));
        return false;
      }
      const from = foundRow();
      at = from < 0 ? (step < 0 ? toWhole(derived.rows.length - 1) : toWhole(0)) : (toWhole(from) + step + n) % n;
      // A group row is no match: the next one that opens or a record row is.
      for (let k = 0; k < n && whole.rows[at]?.kind === 'group'; k++) at = (at + step + n) % n;
      if (whole.rows[at]?.kind === 'group') {
        announce(msgs.found(null, '', ''));
        return false;
      }
    } else {
      const list = matchRows();
      if (!list.length) {
        announce(msgs.found(null, '', ''));
        return false;
      }
      const was = found?.id ?? null;
      const k = was === null ? -1 : list.findIndex((r) => r.id === was);
      const row = list[k < 0 ? (step < 0 ? list.length - 1 : 0) : (k + step + list.length) % list.length] as Extract<Row, { kind: 'record' }>;
      id = row.id;
      if (whole.indexOf(id) < 0) expandTo(row);
      at = whole.indexOf(id);
      if (at < 0) return false;
    }
    found = { row: at, id };
    at = bring(at);
    const r = derived.rows[at];
    const record = r?.kind === 'record' ? source.get(r.id) : undefined;
    const hit = record === undefined ? [] : finder.found(record);
    // Range mode: the server matched the row, so one whose own text holds no word keeps the column the user was in.
    const col = hit[0] ?? focus.col;
    stamp++;
    setFocus({ row: at, col }, true, focusedIn() !== null);
    announce(msgs.found(foundNow(), ...foundCell(at, col)));
    return true;
  };

  /** The given search with its words, or null when it holds none. */
  const searchOf = (next: GridSearch | null): typeof search => {
    const words = next ? searchWords(next.text) : [];
    return words.length ? { words, filter: next?.filter !== false } : null;
  };
  const sameSearch = (a: typeof search, b: typeof search): boolean =>
    a === b || (a !== null && b !== null && a.filter === b.filter && a.words.length === b.words.length && a.words.every((w, i) => w === b.words[i]));
  /** A pivot has no record text to search, and in range mode only a server that declares `search` can match or filter. */
  const refuses = (next: NonNullable<typeof search>): boolean => pivot !== undefined || (open !== undefined && (support?.search !== true || !next.filter));

  const setSearch = (next: GridSearch | null): boolean => {
    const want = searchOf(next);
    if (want && refuses(want)) {
      // Said while the grid is being built too: nothing else tells the app that the search it gave is not running.
      announce(msgs.cannotSearch);
      return false;
    }
    if (sameSearch(want, search)) return true;
    const refiltered = search?.filter === true || want?.filter === true || open !== undefined;
    search = want;
    found = null;
    matched = null;
    saidRows = -1;
    refreshFinder();
    if (refiltered) refresh();
    else {
      stamp++;
      render();
    }
    return true;
  };

  const adopt = (next: GridSelection | GridQuerySelection): void => {
    value = next;
    all = next.all ?? null;
    sel = next.all ? { rows: [], anchor: next.anchor, ranges: next.ranges } : next;
    selRows = new Set(sel.rows);
    except = new Set(next.all?.except);
    selSets = next.ranges.map((r) => ({ rows: new Set(r.rows), cols: new Set(r.cols) }));
  };

  /** Whether row selection holds the record: in a query selection every record but the ones taken out. */
  const picked = (id: Id): boolean => (all ? !except.has(id) && selectable(id) : selRows.has(id));

  /** Re-reads where the active range is shown after the selection, rows, or columns changed. */
  function measure(): void {
    const last = sel.ranges.at(-1);
    activeRect = last ? rectOf(last, pos) : null;
  }

  /**
   * How many rows a query selection holds: the row count the grid shows (its `aria-rowcount`), less the records taken
   * out. -1 while the server has not said how many rows there are, so the announcement names no number it cannot
   * stand behind.
   */
  const allCount = (): number => {
    const n = serverCount();
    return n < 0 ? -1 : Math.max(0, n - except.size - keptOut());
  };

  let outCount: { readonly of: DerivedRows; readonly n: number } | null = null;
  /**
   * Records of this query the source keeps out of row selection: drawn unticked, so not counted either. Counted over
   * the window, not the store, which in range mode also holds records of earlier queries. Only the rows received are
   * known here; the server leaves the rest out of what it acts on.
   */
  const keptOut = (): number => {
    if (!source.selectable) return 0;
    if (outCount?.of !== derived) {
      let n = 0;
      for (const r of whole.rows) if (r?.kind === 'record' && !selectable(r.id)) n++;
      outCount = { of: derived, n };
    }
    return outCount.n;
  };

  const describe = (prev: GridSelection | GridQuerySelection, next: GridSelection | GridQuerySelection): string => {
    if (next.ranges !== prev.ranges) {
      const [one, ...more] = next.ranges;
      if (!one) return msgs.noneSelected;
      if (!more.length) return msgs.rangeSelected(one.rows.length, one.cols.length);
      return msgs.rangesSelected(next.ranges.length, next.ranges.reduce((n, r) => n + r.rows.length * r.cols.length, 0));
    }
    if (next.all) {
      if (next.all === prev.all) return '';
      const n = allCount();
      return n < 0 ? msgs.allSelected(next.all.except.length) : msgs.rowsSelected(n);
    }
    if (prev.all) return msgs.rowsSelected(next.rows.length);
    return next.rows !== prev.rows ? msgs.rowsSelected(next.rows.length) : '';
  };

  /** Draws `next`. `quiet` skips the announcement, for a fill preview. */
  const show = (next: GridSelection | GridQuerySelection, quiet = false): void => {
    const prev = value;
    adopt(next);
    measure();
    stamp++;
    render();
    drawHeaders();
    if (!quiet) announce(describe(prev, next));
  };

  /** `next` without the rows the source keeps out of row selection, keeping the current rows when that leaves them as they are. */
  const selectableOnly = <T extends GridSelection | GridQuerySelection>(next: T): T => {
    if (next.all || next.rows.every(selectable)) return next;
    const rows = next.rows.filter(selectable);
    return { ...next, rows: rows.length === sel.rows.length && rows.every((id, i) => id === sel.rows[i]) ? sel.rows : rows };
  };

  /**
   * A selection given from outside, as this grid can hold it. A grid that makes no query selection cannot show one,
   * and neither can one whose window answers with other records: both take the rows they can read, which is none.
   * A query that only sorts differently holds the same records, so it is taken, carrying the query the grid sends.
   */
  const taken = (next: GridSelection | GridQuerySelection): GridSelection | GridQuerySelection => {
    if (!next.all) return selectableOnly(next);
    if (!allQuery || (range && rowsKeyOf(next.all.query) !== range.rowsKey)) return { rows: [], anchor: next.anchor, ranges: next.ranges };
    return { all: { query: range?.query ?? next.all.query, except: next.all.except }, anchor: next.anchor, ranges: next.ranges };
  };

  /** A user gesture's selection: shown and reported, or only reported when the selection is controlled. */
  const apply = (gesture: GridSelection | GridQuerySelection): void => {
    const next = selectableOnly(gesture);
    if (next === value) return;
    if (!controlled) show(next);
    options.onSelectionChange?.(next);
  };

  /**
   * A Shift row range from the row anchor to display row `to`. Without a shown anchor it starts at
   * `fallback` (the row focused before the gesture), which becomes the anchor.
   */
  const shiftRows = (to: number, fallback: number, add: boolean): GridSelection => {
    let from = sel.anchor === null ? -1 : derived.indexOf(sel.anchor);
    let base = sel;
    if (from < 0) {
      from = derived.rows[fallback]?.kind === 'record' ? fallback : to;
      const r = derived.rows[from];
      base = { ...sel, anchor: r?.kind === 'record' ? r.id : null };
    }
    return extendRows(base, recordsBetween(derived.rows, from, to), add);
  };

  const toggleAll = (): void => {
    if (allQuery) return apply(all ? { rows: [], anchor: sel.anchor, ranges: sel.ranges } : wholeQuery());
    const ids = filteredIds();
    const on = selectedFiltered() < ids.length;
    // Clearing also drops rows the filter hides or an earlier range query received. Kept, they would turn checked into mixed and the header could never clear.
    apply(setRows(sel, on ? ids : sel.rows, on));
  };

  /** The whole of the current server query as the selection, nothing taken out. Range mode with `selectAll: 'query'` only. */
  const wholeQuery = (): GridQuerySelection => ({ all: { query: range?.query ?? { sort: state.sort, filters: state.filters, zone }, except: [] }, anchor: sel.anchor, ranges: sel.ranges });

  /** A row toggle: out of the query selection, or back into it, in place of adding an id to a list. */
  const flipRow = (id: Id): GridSelection | GridQuerySelection =>
    all ? (selectable(id) ? flipExcept({ all, anchor: sel.anchor, ranges: sel.ranges }, id) : value) : toggleRow(sel, id);

  const span = (from: CellFocus, to: CellFocus): CellRange | null =>
    rangeBetween(
      derived.rows,
      lay.cols.map((c) => c.id),
      from,
      to,
      TOOLS,
    );

  /** Display cell of the active range's anchor, else the focused cell. */
  const anchorCell = (): CellFocus => {
    const r = sel.ranges.at(-1);
    const row = r?.rows[0] === undefined ? -1 : derived.indexOf(r.rows[0]);
    const col = r?.cols[0] === undefined ? -1 : pos.col(r.cols[0]);
    return row >= 0 && col >= 0 ? { row, col } : focus;
  };

  /** The body cell under a viewport point, clamped to the grid, so a point past an edge maps to the edge cell. */
  const cellAtPoint = (x: number, y: number): CellFocus => {
    const box = grid.getBoundingClientRect();
    const end = derived.rows.length;
    const vy = y - box.top - headHeight();
    // Rows pinned at the bottom stand on the scrollport's edge, or under the last row when the rows are fewer.
    const under = Math.min(rowAxis.viewport, rowTop(end)) - pinnedBottom();
    const row = vy < pinnedTop() ? rowAt(vy) : pb && vy >= under ? rowAt(rowTop(end - pb) + vy - under) : Math.min(rowAt(vy + rowPos()), end - pb - 1);
    const px = inlineX(x, box);
    const n = lay.cols.length;
    let col: number;
    if (lay.left > 0 && px < lay.leftWidth) {
      col = 0;
      while (col < lay.left - 1 && px >= (lay.stick[col + 1] as number)) col++;
    } else if (lay.right < n && px >= grid.clientWidth - lay.rightWidth) {
      const fromRight = grid.clientWidth - px;
      col = n - 1;
      while (col > lay.right && fromRight > (lay.stick[col] as number) + (lay.widths[col] as number)) col--;
    } else {
      col = lay.left + itemAt(lay.center, px - lay.leftWidth + scrollX());
    }
    return { row, col };
  };

  /** Scrolls when a drag point is near or past an edge of the scrolling area (below the header rows, between the pinned columns). */
  const edgeScroll = (x: number, y: number): void => {
    const box = grid.getBoundingClientRect();
    const step = (p: number, lo: number, hi: number): number => {
      const d = p < lo + EDGE_PX ? p - lo - EDGE_PX : p > hi - EDGE_PX ? p - hi + EDGE_PX : 0;
      return Math.sign(d) * Math.min(Math.ceil(Math.abs(d) / 2), EDGE_MAX_STEP_PX);
    };
    const dy = step(y, box.top + headHeight() + pinnedTop(), box.top + grid.clientHeight - foot * rh - pinnedBottom());
    const dx = step(inlineX(x, box), lay.leftWidth, grid.clientWidth - lay.rightWidth);
    if (dy) scrollToY(rowPos() + dy);
    if (dx) scrollToX(scrollX() + dx);
  };

  /** Stops the gesture now under way, if there is one: see `track`. */
  let endGesture: (() => void) | null = null;

  /**
   * The one path every pointer gesture in the grid takes: cell ranges, the fill handle, column moves and column
   * resizes. It follows the pointer that pressed and no other, so a second finger or a mouse that comes along never
   * steers it. `up` ends it; `cancel` ends it where the browser took the gesture over, which it does as soon as it
   * decides a touch is a scroll, and then the grid must look as it did before the press: no `pointerup` is coming,
   * and listeners or a frame loop left behind would move, select or scroll the grid on their own long after the
   * finger left. `tick` runs every frame until either end.
   */
  const track = (e: PointerEvent, on: { move?: (ev: PointerEvent) => void; up?: () => void; cancel?: () => void; tick?: () => void }): void => {
    // One gesture at a time, and none outlives the grid: a press whose release never came stops listening here.
    endGesture?.();
    const id = e.pointerId;
    const loop = (): void => {
      on.tick?.();
      raf = requestAnimationFrame(loop);
    };
    const off = (): void => {
      endGesture = null;
      cancelAnimationFrame(raf);
      doc.removeEventListener('pointermove', moved);
      doc.removeEventListener('pointerup', ended);
      doc.removeEventListener('pointercancel', cancelled);
    };
    const moved = (ev: PointerEvent): void => void (ev.pointerId === id && on.move?.(ev));
    const ended = (ev: PointerEvent): void => {
      if (ev.pointerId !== id) return;
      off();
      on.up?.();
    };
    const cancelled = (ev: PointerEvent): void => {
      if (ev.pointerId !== id) return;
      off();
      on.cancel?.();
    };
    let raf = on.tick ? requestAnimationFrame(loop) : 0;
    endGesture = off;
    doc.addEventListener('pointermove', moved);
    doc.addEventListener('pointerup', ended);
    doc.addEventListener('pointercancel', cancelled);
  };

  /**
   * Follows a pointer drag over body cells, auto-scrolling near the edges. `onCell` gets each new
   * cell under the pointer; `onEnd` the last one when the button is released; `onCancel` nothing, when the browser
   * took the gesture over and the drag has to leave no trace.
   */
  const drag = (e: PointerEvent, onCell: (to: CellFocus) => void, onEnd: (to: CellFocus) => void, onCancel: () => void): void => {
    let x = e.clientX;
    let y = e.clientY;
    let last = cellAtPoint(x, y);
    const visit = (): void => {
      const to = cellAtPoint(x, y);
      if (to.row === last.row && to.col === last.col) return;
      last = to;
      onCell(to);
    };
    track(e, {
      move: (ev) => {
        x = ev.clientX;
        y = ev.clientY;
      },
      tick: () => {
        edgeScroll(x, y);
        visit();
      },
      up: () => {
        visit();
        onEnd(last);
      },
      cancel: onCancel,
    });
  };

  /** Plain press: a new range on drag. Shift: the active range now ends here. Ctrl/Cmd: another range. */
  const startRange = (e: PointerEvent, at: CellFocus): void => {
    const add = e.ctrlKey || e.metaKey;
    const row = derived.rows[at.row];
    const col = lay.cols[at.col];
    const before = sel;
    if (add && !e.shiftKey && row?.kind === 'record' && col && inRange(at.row, at.col)) {
      apply(deselectCell(sel, row.id, col.id));
      return;
    }
    const from = e.shiftKey ? anchorCell() : at;
    let base = e.shiftKey || add ? sel : clearRanges(sel);
    // Like a spreadsheet, the cell that was active before Ctrl+click stays in the selection.
    const seed = add && !sel.ranges.length && focusRect() ? span(focus, focus) : null;
    if (seed) base = putRange(sel, seed, true);
    const put = (to: CellFocus): void => {
      const r = span(from, to);
      if (r) apply(putRange(base, r, add));
    };
    if (e.shiftKey || add) put(at);
    else apply(base);
    drag(
      e,
      put,
      (to) => {
        if (to.row !== at.row || to.col !== at.col) setFocus(to, true);
      },
      // A swipe the browser turned into a scroll selected nothing: the selection goes back to the one it pressed on.
      () => apply(before),
    );
  };

  type CellWrite = { readonly id: Id; readonly def: Column<R>; readonly value: Scalar };
  /** A cell a paste or fill is about to write: the record it goes on, which `validate` reads, and the text a paste took it from. */
  type Pasted = CellWrite & { readonly record: R; readonly text?: string };
  /** Writes every cell in one source transaction, which a Store keeps as one undo step. Returns the cells written. */
  const write = (all: readonly CellWrite[]): number => {
    const cells = all.filter((c) => opens(c.def, c.id));
    if (!cells.length || !source.transact) return 0;
    source.transact((draft) => {
      for (const { id, def, value } of cells) {
        const set = def.set;
        // The value the cell already holds is no edit: it would take an undo step and go to the server.
        if (set) draft.update(id, (r) => (sameValue(def.value(r), value) ? r : set(r, value)));
      }
    });
    return cells.length;
  };

  /** `write` for paste and fill: a throw is announced (`failed`) and returns null. A Store has then applied nothing. */
  const tryWrite = (cells: readonly CellWrite[]): number | null => {
    try {
      return write(cells);
    } catch (err) {
      announce(failed(err));
      return null;
    }
  };

  /** Which paste or fill holds each cell whose check is still running, so a newer gesture takes the cells it writes and no others. */
  const held = new Map<string, number>();
  let gesture = 0;

  /**
   * Puts every cell through its column's `validate`, then writes those that passed as one transaction and hands
   * `done` how many were written (null when the write threw) and every cell refused, the parse refusals in `refused`
   * among them. A column with an asynchronous check holds the gesture until every answer is in, so it stays one write
   * and one undo step. What happened meanwhile stands: a cell a newer paste or fill took is left to it, and a cell
   * whose value changed or whose record went is kept as it is and reported.
   */
  const writeChecked = (cells: readonly Pasted[], refused: CellError[], done: (written: number | null, refused: readonly CellError[]) => void): void => {
    const mine = ++gesture;
    /** Tells the ids `1` and `'1'` apart, which are two records. */
    const key = (c: Pasted): string => JSON.stringify([c.def.id, c.id]);
    const keep: Pasted[] = [];
    const waiting: PromiseLike<unknown>[] = [];
    const deny = (c: Pasted, why: string): void => void refused.push({ row: c.id, col: c.def.id, text: c.text ?? text(c.value), message: why });
    const mineStill = (c: Pasted): boolean => held.get(key(c)) === mine;
    for (const c of cells) {
      // A cell the source or its column keeps out of editing is skipped before the check, as `write` skips it after one: it is neither written nor refused.
      if (!opens(c.def, c.id)) continue;
      held.set(key(c), mine);
      if (!c.def.validate) {
        keep.push(c);
        continue;
      }
      let answer: string | null | undefined | PromiseLike<string | null | undefined>;
      try {
        answer = c.def.validate(c.value, c.record) ?? null;
      } catch (err) {
        answer = message(err);
      }
      if (answer === null) keep.push(c);
      else if (typeof answer === 'string') deny(c, answer);
      // An answer of nothing is no error message, as a synchronous check that returns nothing is none.
      else waiting.push(answer.then((m) => ((m ?? null) === null ? void keep.push(c) : deny(c, m as string)), (err: unknown) => deny(c, message(err))));
    }
    const release = (): void => {
      for (const c of cells) if (mineStill(c)) held.delete(key(c));
    };
    if (!waiting.length) {
      release();
      return done(tryWrite(keep), refused);
    }
    announce(msgs.checking);
    void Promise.all(waiting).then(() => {
      // A cell a newer gesture has taken is left to it without a word here: that gesture reports it.
      const ours = keep.filter(mineStill);
      release();
      if (destroyed) return;
      const unchanged = ours.filter((c) => {
        const now = source.get(c.id);
        if (now !== undefined && sameValue(c.def.value(now), c.def.value(c.record))) return true;
        deny(c, msgs.changedWhileChecking(c.def.header, now === undefined ? '' : (c.def.screen ?? text)(c.def.value(now))));
        return false;
      });
      done(tryWrite(unchanged), refused);
    });
  };

  const dataCols = (from: number, to = lay.cols.length - 1): Column<R>[] => lay.cols.slice(from, to + 1).filter((c) => !TOOLS.has(c.id));

  /** Repeats or extends the source rectangle down to display row `t.at` or right to display column `t.at`, and calls `done` once it has written. */
  const fill = (from: Rect, t: FillTo, done?: () => void): void => {
    const rows = recordsBetween(derived.rows, from.top, from.bottom);
    const cols = dataCols(from.left, from.right);
    const get = (id: Id): R => source.get(id) as R;
    const cells: Pasted[] = [];
    if (t.down) {
      const targets = recordsBetween(derived.rows, from.bottom + 1, t.at);
      for (const def of cols) {
        if (!def.set) continue;
        const values = fillValues(rows.map((id) => def.value(get(id))), targets.length);
        targets.forEach((id, k) => cells.push({ id, def, value: values[k] ?? null, record: get(id) }));
      }
    } else {
      const targets = dataCols(from.right + 1, t.at);
      for (const id of rows) {
        const values = fillValues(cols.map((def) => def.value(get(id))), targets.length);
        targets.forEach((def, k) => {
          if (def.set) cells.push({ id, def, value: values[k] ?? null, record: get(id) });
        });
      }
    }
    writeChecked(cells, [], (written, refused) => {
      if (written === null) return;
      done?.();
      announce(msgs.filled(written, refused));
    });
  };

  /**
   * Delete over a range of cells clears them: the cells a copy would take, which are the ones shown now, written
   * through the checks and the one write a paste of empty cells goes through, so the lot is one undo step. A cell of
   * a column with no `set`, or of a record the source keeps out of editing, is left alone and counted in neither
   * number; one whose column cannot read an empty value is refused, as that paste is refused. False when the shown
   * cells are one or none, or when several ranges do not line up into a block: Delete then opens an empty editor.
   */
  const clearRange = (): boolean => {
    const block = sel.ranges.length ? copyBlock(sel.ranges, pos) : null;
    if (!block || block.rows.length * block.cols.length < 2) return false;
    const cells: Pasted[] = [];
    const refused: CellError[] = [];
    for (const id of block.rows) {
      // Range mode: a row of the range whose record has not arrived is neither cleared nor counted.
      const record = source.get(id) as R | undefined;
      if (record === undefined) continue;
      for (const c of block.cols) {
        const def = defOf(c);
        if (!opens(def, id)) continue;
        const value = valueOf(def, '', record, true);
        if (value instanceof Error) refused.push({ row: id, col: c, text: '', message: value.message });
        else cells.push({ id, def, value, record, text: '' });
      }
    }
    // Not one cell of the range may be written or read empty: the gesture is left to the editor, which opens on none
    // of them either, so a read-only grid answers Delete as it did before.
    if (!cells.length && !refused.length) return false;
    writeChecked(cells, refused, (written, rejected) => {
      if (written !== null) announce(msgs.cleared(written, rejected));
    });
    return true;
  };

  /** The far corner of the source and its fill target. */
  const fillCorner = (from: Rect, to: FillTo | null): CellFocus =>
    to ? (to.down ? { row: to.at, col: from.right } : { row: from.bottom, col: to.at }) : { row: from.bottom, col: from.right };

  /** Draws the source and target as the selection, without announcing it. */
  const previewFill = (from: Rect, to: FillTo | null, before: GridSelection): void => {
    const r = span({ row: from.top, col: from.left }, fillCorner(from, to));
    if (r) show(putRange(before, r, false), true);
  };

  /** Ends a fill gesture, pointer or keyboard: puts back the selection the preview replaced, writes, and selects source and target. */
  const endFill = (from: Rect, to: FillTo | null, before: GridSelection): void => {
    const r = span({ row: from.top, col: from.left }, fillCorner(from, to));
    show(before, true);
    if (!to || !r) return;
    const was = sel;
    fill(from, to, () => void (sel === was && apply(putRange(before, r, false))));
  };

  /** The row drag under way: what it moves and where it would land. */
  let moving: { readonly ids: readonly Id[]; to: { readonly target: Id; readonly place: RowPlace; readonly refusal: string | null } | null } | null = null;
  const markDrop = (row: number, place: RowPlace | null, refused = false): void => {
    for (const el of body.querySelectorAll('[data-row-drop]')) el.removeAttribute('data-row-drop');
    const el = place && mounted.get(row)?.el;
    if (el) el.dataset.rowDrop = refused ? 'refused' : place;
  };
  const endMove = (): void => {
    endGesture?.();
    moving = null;
    markDrop(-1, null);
    grid.removeAttribute('data-moving');
  };
  /**
   * The place under content y: the upper part of a row is before it, the lower part after it, and in a tree whose
   * parent can change the middle is into it. After an open parent is before its first child, where the line is drawn.
   */
  const dropAt = (row: number, y: number): { readonly target: Id; readonly place: RowPlace } | null => {
    const r = derived.rows[row];
    if (r?.kind !== 'record') return null;
    if (y >= rowTop(derived.rows.length) && !pb) {
      let target = r.id;
      for (let p = parentOf(target), n = 0; p !== null && n < derived.rows.length; p = parentOf(p), n++) target = p;
      return { target, place: 'after' };
    }
    const at = (y - rowTop(row)) / rowSize(row);
    const nests = rowOrder?.parent !== undefined && query.parent !== undefined;
    if (nests && ((at >= 0.25 && at < 0.75) || (at >= 0.75 && r.hasChildren && r.expanded))) return { target: r.id, place: 'into' };
    return { target: r.id, place: at < 0.5 ? 'before' : 'after' };
  };
  const startMove = (e: PointerEvent, id: Id): void => {
    let { clientX: x, clientY: y } = e;
    const [x0, y0] = [x, y];
    track(e, {
      move: (ev) => {
        ({ clientX: x, clientY: y } = ev);
        if (moving || Math.hypot(x - x0, y - y0) < DRAG_START_PX) return;
        moved = true;
        const still = heldStill();
        if (still !== null) {
          endMove();
          return announce(still);
        }
        moving = { ids: movedWith(id), to: null };
        grid.dataset.moving = '';
      },
      tick: () => {
        if (!moving) return;
        edgeScroll(x, y);
        const { row } = cellAtPoint(x, y);
        const drop = isPinned(row) ? null : dropAt(row, y - grid.getBoundingClientRect().top - headHeight() + rowPos());
        moving.to = drop && !moving.ids.includes(drop.target) ? { ...drop, refusal: refusesMove(moving.ids, drop.target, drop.place) } : null;
        markDrop(row, moving.to && moving.to.place, moving.to?.refusal != null);
      },
      up: () => {
        const drop = moving;
        endMove();
        if (drop?.to) moveRows(drop.ids, drop.to.target, drop.to.place);
      },
      cancel: endMove,
    });
  };
  /** Set when the press on a handle became a drag, so the click that ends it opens no menu. */
  let moved = false;
  /** The moves of a row as a menu, for a user who cannot drag: a press on the handle, or Enter on its cell. */
  const openMoves = (row: number): void => {
    const r = derived.rows[row];
    const cell = mounted.get(row)?.cells.get(lay.index.get(MOVE_COLUMN) ?? -1);
    if (r?.kind !== 'record' || !cell) return;
    const still = heldStill();
    if (still !== null) return announce(still);
    if (!writable(r.id)) return announce(msgs.moveRefused);
    const items: [string, Parameters<typeof stepRow>[1], DrawnIcon?][] = [[msgs.moveUp, 'up', 'arrow-up'], [msgs.moveDown, 'down', 'arrow-down']];
    if (rowOrder?.parent && query.parent) items.push([msgs.moveOut, 'out'], [msgs.moveIn, 'in']);
    pop.open(cell, 'menu', msgs.moveRow(nameOf(source.get(r.id) as R)), items.map(([label, to, name]) => menuItem(label, () => stepRow(r.id, to), name)), backToCell);
  };

  const startFill = (e: PointerEvent): void => {
    const from = actOn();
    if (!from) return;
    const before = sel;
    let to: FillTo | null = null;
    drag(
      e,
      (cell) => {
        to = cell.row > from.bottom ? { down: true, at: cell.row } : cell.col > from.right ? { down: false, at: cell.col } : null;
        previewFill(from, to, before);
      },
      () => endFill(from, to, before),
      // Nothing filled: `endFill` with no target only puts the preview's selection back.
      () => endFill(from, null, before),
    );
  };

  /** Alt+Enter: fill mode on what a fill handle drag would fill from. False when there is nothing to fill from or nothing can be written. */
  const startKeyFill = (): boolean => {
    const from = cellSel && source.transact && !session && focus.row >= 0 ? actOn() : null;
    if (!from) return false;
    filling = { from, top: derived.rows[from.top], bottom: derived.rows[from.bottom], before: sel, to: null };
    announce(msgs.fillMode(recordsBetween(derived.rows, from.top, from.bottom).length, dataCols(from.left, from.right).length, rtl));
    return true;
  };

  /** Leaves fill mode and puts back the selection its preview replaced. `redraw` false for a caller that redraws anyway. */
  function cancelFill(redraw = true): void {
    if (!filling) return;
    const { before } = filling;
    filling = null;
    if (redraw) show(before, true);
    else adopt(before);
    announce(msgs.fillCancelled);
  }

  /** The next record row after (`dir` 1) or before (-1) display row `i`, or -1. */
  const recordRow = (i: number, dir: 1 | -1): number => {
    for (let p = i + dir; p >= 0 && p < derived.rows.length; p += dir) if (derived.rows[p]?.kind === 'record') return p;
    return -1;
  };

  /** One Shift+arrow step of the fill target. Down and Right grow it on their axis (switching axis starts it over), Up and Left shrink it. */
  const fillStep = (from: Rect, to: FillTo | null, down: boolean, grow: boolean): FillTo | null => {
    const edge = down ? from.bottom : from.right;
    const at = to?.down === down ? to.at : edge;
    if (!grow && at === edge) return to;
    const next = down ? recordRow(at, grow ? 1 : -1) : at + (grow ? 1 : -1);
    if (grow && (down ? next < 0 : !isData(next))) return to;
    return next > edge ? { down, at: next } : null;
  };

  const display = (def: Column<R>, r: R): string => {
    const v = def.value(r);
    return def.format ? def.format(v, r) : text(v);
  };

  /**
   * Pasted (`pasted`) or typed text as the cell's value, or an Error naming why it is refused: the column's `parse`,
   * else one of its `options` by the label the editor shows and then by the value's own text, else the default for its
   * `type`, which reads the grid's locale form of a number or a day as well as the plain one. Empty text clears the
   * cell whatever the type, an `options` column included, so a copied block with an empty cell pastes back.
   */
  const valueOf = (def: Column<R>, t: string, record: R, pasted = false): Scalar | Error => {
    if (def.parse) return def.parse(t, record);
    const s = t.trim();
    if (def.options) {
      const byLabel = def.options.findIndex((v) => optionText(def, v, record) === s);
      const at = byLabel >= 0 ? byLabel : def.options.findIndex((v) => text(v) === s);
      if (at >= 0) return def.options[at] as Scalar;
      return s === '' ? null : new Error(msgs.notOption(t));
    }
    const v = parseByType(def.type ?? 'text', t, msgs, read);
    if (!pasted || typeof v !== 'number') return v;
    const other = read.number(s);
    if (other === undefined || other === v) return v;
    // Two readings of the same text (`1.234` in a locale that groups with a point): the one the column itself would
    // write as this text is the one it came from. Neither, and the text is refused rather than guessed at. The editor
    // needs none of this: a number editor hands over the plain form.
    for (const n of [v, other]) if (optionText(def, n, record) === s) return n;
    return new Error(msgs.notNumber(t));
  };

  /** What a copy takes: the ranges (Excel's multiple-selection rule), else the selected rows, else the focused cell. Null when there is nothing or the ranges do not line up. */
  const copyCells = (): string[][] | null => {
    let rows: readonly Id[];
    let cols: readonly string[];
    if (sel.ranges.length) {
      const block = copyBlock(sel.ranges, pos);
      if (!block) return null;
      ({ rows, cols } = block);
    } else if (rowSel && (selRows.size || all)) {
      // A query selection also holds rows the grid has not received; a copy takes the selected rows it has.
      rows = derived.rows.flatMap((r) => (r.kind === 'record' && picked(r.id) ? [r.id] : []));
      cols = dataCols(0).map((c) => c.id);
    } else {
      const r = derived.rows[focus.row];
      const c = lay.cols[focus.col];
      if (r?.kind !== 'record' || !c || TOOLS.has(c.id)) return null;
      rows = [r.id];
      cols = [c.id];
    }
    if (!rows.length) return null;
    const byId = new Map([...defs, ...lay.cols].map((d) => [d.id, d]));
    return rows.map((id) => {
      const record = source.get(id) as R;
      return cols.map((c) => display(byId.get(c) as Column<R>, record));
    });
  };

  /**
   * Pastes a TSV block at the top-left of the active range (or the focused cell), in display order,
   * so it reaches rows past the visible area. A range that is a whole multiple of the block is
   * tiled with it, as spreadsheets do. Columns without `set` are skipped.
   */
  const paste = (tsv: string): void => {
    const rect = actOn();
    if (!rect) {
      announce(msgs.pasteNeedsRange);
      return;
    }
    const block = parseTsv(tsv);
    const h = block.length;
    // A loop, not Math.max(...): spreading a full spreadsheet column (a million lines) overflows the call stack.
    let w = 0;
    for (const r of block) w = Math.max(w, r.length);
    const inRows = recordsBetween(derived.rows, rect.top, rect.bottom).length;
    const inCols = dataCols(rect.left, rect.right).length;
    const tile = inRows % h === 0 && inCols % w === 0;
    const rows: Id[] = [];
    for (let i = rect.top; i < derived.rows.length && rows.length < (tile ? inRows : h); i++) {
      const r = derived.rows[i];
      if (r?.kind === 'record') rows.push(r.id);
    }
    const cols = dataCols(rect.left).slice(0, tile ? inCols : w);
    const cells: Pasted[] = [];
    const errors: CellError[] = [];
    rows.forEach((id, i) => {
      const record = source.get(id) as R;
      cols.forEach((def, j) => {
        const t = block[i % h]?.[j % w];
        if (t === undefined || !def.set) return;
        const value = valueOf(def, t, record, true);
        if (value instanceof Error) errors.push({ row: id, col: def.id, text: t, message: value.message });
        else cells.push({ id, def, value, record, text: t });
      });
    });
    const was = sel;
    writeChecked(cells, errors, (written, refused) => {
      if (written === null) return options.onPaste?.({ written: 0, errors: refused });
      // Only the selection this paste started from is replaced by its range: a check that took a while must not take
      // the selection back from wherever the user has put it since.
      if (rows.length && cols.length && sel === was) apply({ ...was, ranges: [{ rows, cols: cols.map((c) => c.id) }] });
      options.onPaste?.({ written, errors: refused });
      announce(msgs.pasted(written, refused, tile ? 0 : h - rows.length, tile ? 0 : w - cols.length));
    });
  };

  const message = (err: unknown): string => (err instanceof Error ? err.message : String(err));

  /** Removes the editor and redraws its cell; focus returns to the active cell when the editor had it. */
  const closeEditor = (cell: { readonly row: Id }): void => {
    if (!session) return;
    const { wrap } = session;
    const had = inEditor(focused());
    unwatchFocus();
    session.control.destroy?.();
    session = null;
    wrap.parentElement?.removeAttribute('data-editing');
    wrap.remove();
    const i = derived.indexOf(cell.row);
    const slot = mounted.get(i);
    if (slot) draw(slot, i);
    if (had) cellAt(focus)?.focus({ preventScroll: true });
  };

  /** Shows the session state on the editor: the error or pending message, aria-invalid, aria-busy. */
  const paintEditor = (): void => {
    if (!session) return;
    const { control, msg } = session;
    const note = edit.kind === 'error' ? edit.message : edit.kind === 'validating' ? msgs.checking : '';
    msg.textContent = note;
    msg.hidden = !note;
    msg.toggleAttribute('data-pending', edit.kind === 'validating');
    const states: Record<string, string | null> = {
      'aria-invalid': edit.kind === 'error' ? 'true' : null,
      'aria-busy': edit.kind === 'validating' ? 'true' : null,
      'aria-describedby': note ? msg.id : null,
    };
    if (control.aria) {
      const label = edit.kind === 'idle' ? null : (defOf(edit.cell.col)?.header ?? null);
      control.aria(Object.fromEntries(Object.entries({ 'aria-label': label, ...states }).filter((e): e is [string, string] => e[1] !== null)));
      return;
    }
    for (const [name, v] of Object.entries(states)) {
      if (v === null) control.el.removeAttribute(name);
      else control.el.setAttribute(name, v);
    }
  };

  const focusEditor = (control: CellEditor): void => (control.focus ? control.focus() : control.el.focus({ preventScroll: true }));

  /** True for an element the open edit session owns: its box, its editor's `ownsFocus`, or a popup the two name. */
  const inEditor = (el: Element | null): boolean => session !== null && partOf(session.wrap, el, (x) => session?.control.ownsFocus?.(x) === true);

  /** The innermost element a focus event started on, which a shadow root otherwise hides behind its host. */
  const sourceOf = (e: Event): Element | null => (e.composedPath()[0] as Element | undefined) ?? (e.target as Element | null);

  /** The one place the edit session changes. Returns false when the event did not apply. */
  const dispatch = (event: EditEvent<After>): boolean => {
    const prev = edit;
    edit = transition(edit, event);
    if (edit === prev) return false;
    if (edit.kind === 'idle' && prev.kind !== 'idle') closeEditor(prev.cell);
    else paintEditor();
    if (edit.kind === 'error') announce(edit.message);
    return true;
  };

  /** Puts focus back in the open editor, scrolling its cell into view. */
  const reopen = (): void => {
    const at = editAt();
    if (!session || at.row < 0 || at.col < 0) return;
    setFocus(at, true);
    focusEditor(session.control);
  };

  /** Ends a session whose cell went away under it (record removed or hidden, column removed or hidden), and notices a write from elsewhere. */
  function checkEdit(): void {
    if (edit.kind === 'idle' || !session) return;
    const def = defOf(edit.cell.col);
    const record = source.get(edit.cell.row);
    const header = def?.header ?? edit.cell.col;
    const away = derived.indexOf(edit.cell.row) < 0;
    if (def && away && edit.kind === 'validating' && whole.indexOf(edit.cell.row) >= 0) {
      // On another page while its check runs: the answer still writes it, out of a row that shows another record now.
      session.wrap.parentElement?.removeAttribute('data-editing');
      session.wrap.remove();
      return;
    }
    if (!def || record === undefined || away || !lay.index.has(edit.cell.col)) {
      dispatch({ type: 'cancel' });
      announce(msgs.editDiscarded(header));
      return;
    }
    if (edit.kind === 'committing') return;
    const now = def.value(record);
    if (Object.is(now, session.seen)) return;
    session.seen = now;
    announce(msgs.changedElsewhere(header, (def.screen ?? text)(now)));
  }

  /**
   * Opens the editor on the focused cell. `typed` is the key that started it (it replaces the
   * value); `value` overrides the starting value (a checkbox toggle). False when the cell is not
   * editable. With a session already open, focus goes back to it instead.
   */
  const startEdit = (typed: string | null, value?: Scalar): boolean => {
    if (session) {
      reopen();
      return true;
    }
    const row = derived.rows[focus.row];
    const def = lay.cols[focus.col];
    if (row?.kind !== 'record' || !opens(def, row.id)) return false;
    const name = editorName(def);
    const factory = editors[name];
    if (!factory) throw new Error(`No cell editor named "${name}"`);
    const record = source.get(row.id) as R;
    // An editor may report a change while it is built, such as the duration editor taking the typed key; no session owns it yet.
    let control: CellEditor | null = null;
    control = factory({
      doc,
      column: def,
      record,
      value: value === undefined ? def.value(record) : value,
      typed,
      changed: () => void (session?.control === control && dispatch({ type: 'input' })),
      time: { zone, calendar: options.calendar, messages: options.timeMessages ?? {}, floating: def.floating?.(record) ?? false, recordZone: def.recordZone?.(record), duration: def.basis, dateGrid, segmentedInput: options.segmentedInput, locale, hourCycle, calendarSystem, weekStart },
    });
    if (!control.aria && !control.el.hasAttribute('aria-label')) control.el.setAttribute('aria-label', def.header);
    const wrap = doc.createElement('div');
    wrap.className = 'fs-grid-editor';
    // WebKit gives a clicked button no focus: it focuses the nearest focusable box around it, which this keeps inside
    // the editor instead of the cell, so a button of the editor no longer ends the edit.
    wrap.tabIndex = -1;
    const msg = doc.createElement('div');
    msg.className = 'fs-grid-edit-msg';
    msg.id = `fs-grid-edit-msg-${++editIds}`;
    msg.hidden = true;
    wrap.append(control.el, msg);
    session = { wrap, control, msg, seen: def.value(record) };
    watchFocus();
    dispatch({ type: 'start', cell: { row: row.id, col: def.id } });
    setFocus(focus, true);
    focusEditor(control);
    const el = control.el;
    if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type === 'text')) el.setSelectionRange(el.value.length, el.value.length);
    return true;
  };

  const writeEdit = (s: Extract<EditState<After>, { kind: 'committing' }>, steal: boolean): void => {
    try {
      write([{ id: s.cell.row, def: defOf(s.cell.col) as Column<R>, value: s.value }]);
    } catch (err) {
      dispatch({ type: 'failed', message: failed(err) });
      if (steal) reopen();
      return;
    }
    dispatch({ type: 'written' });
    if (!s.then) return;
    const i = indexOfRow(s.then.row);
    const d = lay.index.get(s.then.col);
    if (i >= 0 && d !== undefined) setFocus({ row: i, col: d }, true);
  };

  /**
   * Parses and validates the draft, then writes it as one transaction and moves focus to `then`.
   * An invalid draft keeps the editor open; `steal` puts focus back in it, which a commit caused by
   * focus leaving the editor does not do.
   */
  const commitEdit = (then: After, steal = true): void => {
    if ((edit.kind !== 'editing' && edit.kind !== 'error') || !session) return;
    const { cell } = edit;
    let draft: Scalar | undefined | Error;
    try {
      draft = session.control.read();
    } catch (err) {
      draft = new Error(message(err));
    }
    const def = defOf(cell.col) as Column<R>;
    const record = source.get(cell.row) as R;
    const token = ++attempts;
    dispatch({ type: 'commit', then, token });
    const parsed = draft === undefined ? new Error(msgs.incomplete) : typeof draft === 'string' ? valueOf(def, draft, record) : draft;
    const value = parsed instanceof Error ? null : parsed;
    const settle = (msg: string | null): void => {
      if (!dispatch({ type: 'validated', token, message: msg, value })) return;
      if (edit.kind === 'committing') return writeEdit(edit, steal);
      checkEdit();
      if (steal) reopen();
    };
    let check: string | null | PromiseLike<string | null>;
    try {
      check = parsed instanceof Error ? parsed.message : (def.validate?.(parsed, record) ?? null);
    } catch (err) {
      check = message(err);
    }
    if (check === null || typeof check === 'string') return settle(check);
    announce(msgs.checking);
    check.then(settle, (err: unknown) => settle(message(err)));
  };

  /** The neighbor of the edit cell `dr` rows down and `dc` columns right, clamped to the grid. */
  const neighbor = (dr: number, dc: number): After => {
    const at = editAt();
    const row = derived.rows[Math.min(Math.max(at.row + dr, 0), derived.rows.length - 1)];
    const col = lay.cols[Math.min(Math.max(at.col + dc, 0), lay.cols.length - 1)];
    return at.row >= 0 && row && col ? { row, col: col.id } : null;
  };

  /** Keys inside the cell editor: Escape cancels; Enter and Tab commit and move, Shift reverses. */
  const editKey = (e: KeyboardEvent): void => {
    // Safari sends the Enter that ends a composition after compositionend, with only keyCode 229 to mark it.
    if (e.isComposing || e.keyCode === 229 || !session || session.control.ownsKey?.(e)) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      dispatch({ type: 'cancel' });
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      const back = e.shiftKey ? -1 : 1;
      commitEdit(e.key === 'Enter' ? neighbor(back, 0) : neighbor(0, back));
    }
  };

  /** Space on a checkbox cell writes the toggled value without showing an editor, unless the value is rejected. */
  const toggleCheck = (): void => {
    const row = derived.rows[focus.row];
    const def = lay.cols[focus.col];
    if (row?.kind !== 'record' || !def) return;
    if (startEdit(null, def.value(source.get(row.id) as R) !== true)) commitEdit(null);
  };

  /** Ctrl/Cmd+D and +R copy the selection's top row (left column) over the rest, or the row above (column to the left) into a one-row (one-column) selection, as spreadsheets do. */
  const fillKey = (down: boolean): void => {
    const rect = actOn();
    if (!rect) return;
    let from: Rect;
    if (down && rect.top === rect.bottom) {
      let p = rect.top - 1;
      while (p >= 0 && derived.rows[p]?.kind !== 'record') p--;
      if (p < 0) return;
      from = { ...rect, top: p, bottom: p };
    } else if (!down && rect.left === rect.right) {
      if (!isData(rect.left - 1)) return;
      from = { ...rect, left: rect.left - 1, right: rect.left - 1 };
    } else {
      from = down ? { ...rect, bottom: rect.top } : { ...rect, right: rect.left };
    }
    fill(from, { down, at: down ? rect.bottom : rect.right });
  };

  const selectAll = (): void => {
    if (cellSel) {
      const rows = derived.rows.flatMap((r) => (r.kind === 'record' ? [r.id] : []));
      const cols = dataCols(0).map((c) => c.id);
      if (rows.length && cols.length) apply({ ...sel, ranges: [{ rows, cols }] });
    } else if (allQuery) {
      apply(wholeQuery());
    } else if (rowSel) {
      apply(setRows(sel, filteredIds(), true));
    }
  };

  /** Ctrl/Cmd shortcuts outside editors. False for keys left to the browser, such as copy and paste. */
  const commandKey = (e: KeyboardEvent): boolean => {
    const k = e.key.toLowerCase();
    const history = historyKey(e);
    if (history) {
      const run = source[history];
      if (!run) return false;
      run.call(source);
      announce(msgs.history(history));
    } else if (k === 'd' || k === 'r') {
      fillKey(k === 'd');
    } else if (k === 'a' && (cellSel || rowSel)) {
      selectAll();
    } else {
      return false;
    }
    return true;
  };

  /** Inside the content of a detail, where the browser's own copy and paste act. */
  const inContent = (t: Element | null): boolean => {
    const el = detailOf(t);
    return el !== null && t !== el.firstElementChild;
  };
  const isEditor = (t: EventTarget | null): boolean => t instanceof Element && t.closest('input,select,textarea,button') !== null;
  const rowIndex = (el: Element): number => indexOfEl.get(el) ?? -1;

  const sortBy = (d: number, add: boolean): void => {
    const def = lay.cols[d];
    if (!def) return;
    if (def.unserved?.sort) return announce(msgs.cannotSort(def.header));
    if (def.sortable === false) return;
    const sort = cycleSort(state.sort, def.id, add);
    const max = support?.maxSort ?? 0;
    if (open && sort.length > max) return announce(msgs.maxSort(max));
    commit({ ...state, sort });
  };

  /** Sets the column to the widest rendered content: its header and the body cells currently mounted. */
  const autosize = (id: string): void => {
    const d = lay.cols.findIndex((c) => c.id === id);
    const def = lay.cols[d];
    if (!def) return;
    let w = 0;
    for (const el of [headCells.get(d), ...[...mounted.values()].map((s) => s.cells.get(d))]) {
      if (!el) continue;
      const old = el.style.width;
      el.style.width = 'max-content';
      w = Math.max(w, Math.ceil(el.getBoundingClientRect().width));
      el.style.width = old;
    }
    commit(setWidth(state, def, w));
  };

  const backToCell = (): void => {
    const a = focused();
    if (!a || a === doc.body || pop.el.contains(a)) cellAt(focus)?.focus({ preventScroll: true });
  };

  /** A menu row: a leading icon or an empty slot of its size, so labels line up. */
  const menuItem = (label: string, run: () => void, name?: DrawnIcon): HTMLElement => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.className = 'fs-item';
    b.setAttribute('role', 'menuitem');
    b.append(name ? icon(container, name, options.icons) : slot(), label);
    b.addEventListener('click', () => {
      pop.close();
      run();
    });
    return b;
  };
  const slot = (): HTMLElement => {
    const el = doc.createElement('span');
    el.className = 'fs-item-end';
    return el;
  };
  const separator = (): HTMLElement => {
    const el = doc.createElement('div');
    el.className = 'fs-sep';
    el.setAttribute('role', 'separator');
    return el;
  };

  const checkbox = (label: string, checked: boolean, change: (input: HTMLInputElement) => void): HTMLElement => {
    const row = doc.createElement('label');
    row.className = 'fs-item';
    const input = doc.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.addEventListener('change', () => change(input));
    row.append(input, label);
    return row;
  };

  const openColumnsPanel = (anchor: Element): void => {
    const boxes = state.columns.map((c) =>
      checkbox(defOf(c.id)?.header ?? c.id, !c.hidden, (input) => {
        const next = setHidden(state, c.id, !input.checked);
        if (next === state) input.checked = true;
        else commit(next);
      }),
    );
    pop.open(anchor, 'dialog', msgs.columns, boxes, backToCell);
  };

  const openMenu = (d: number): void => {
    const def = lay.cols[d];
    const anchor = headCells.get(d);
    if (!def || !anchor) return;
    const { id } = def;
    const pin = state.columns.find((c) => c.id === id)?.pin ?? null;
    const dir = state.sort.find((s) => s.col === id)?.dir;
    // Sort, then the column's place and size, then hiding, the one item that takes something away, last.
    type Item = [string, () => void, DrawnIcon?];
    const sorts: Item[] = [];
    const places: Item[] = [];
    const hide: Item[] = [];
    if (def.sortable !== false) {
      if (dir !== 'asc') sorts.push([msgs.sortAscending, () => commit({ ...state, sort: [{ col: id, dir: 'asc' }] }), 'sort-asc']);
      if (dir !== 'desc') sorts.push([msgs.sortDescending, () => commit({ ...state, sort: [{ col: id, dir: 'desc' }] }), 'sort-desc']);
      if (dir) sorts.push([msgs.unsort, () => commit({ ...state, sort: state.sort.filter((s) => s.col !== id) }), 'x']);
    }
    // Labels name the side on screen: in RTL the start side, pin 'left', is on the right.
    const [toStart, toEnd] = rtl ? [msgs.pinRight, msgs.pinLeft] : [msgs.pinLeft, msgs.pinRight];
    const [backward, forward] = rtl ? [msgs.moveRight, msgs.moveLeft] : [msgs.moveLeft, msgs.moveRight];
    if (pin !== 'left') places.push([toStart, () => commit(setPin(state, id, 'left'))]);
    if (pin !== 'right') places.push([toEnd, () => commit(setPin(state, id, 'right'))]);
    if (pin) places.push([msgs.unpin, () => commit(setPin(state, id, null))]);
    // A pivot's columns sort and pin only: the pivot gives their order and widths.
    if (!pivot) {
      // The chevrons point the way the column moves on screen; an RTL grid mirrors them with the labels.
      if (moveStep(state, id, -1) !== state) places.push([backward, () => commit(moveStep(state, id, -1)), 'chevron-left']);
      if (moveStep(state, id, 1) !== state) places.push([forward, () => commit(moveStep(state, id, 1)), 'chevron-right']);
      places.push([msgs.autosize, () => autosize(id), 'maximize']);
      places.push([msgs.resizeWithKeyboard, () => startKeyResize(id)]);
      places.push([msgs.manageColumns, () => openColumnsPanel(cellAt(focus) ?? grid), 'settings']);
      if (setHidden(state, id, true) !== state) hide.push([msgs.hideColumn, () => commit(setHidden(state, id, true)), 'minus']);
    }
    // A date column's no date and has date live here, not in its filter cell, so the two dates keep their width.
    const blanks: Item[] = [];
    const f = filterOf(state, id);
    if (filterRow && !pivot && def.type === 'date' && def.filterable !== false && (!open || served(id).includes('blank'))) {
      for (const [label, blank] of [[msgs.noDate, true], [msgs.hasDate, false]] as const) {
        // The filter cell shows the choice: it is drawn anew from the state.
        const run = (): void => {
          filterCells.get(d)?.remove();
          filterCells.delete(d);
          commit(setFilter(state, id, { kind: 'blank', blank }));
        };
        if (f?.kind !== 'blank' || f.blank !== blank) blanks.push([label, run, 'filter']);
      }
    }
    // Grouping, for a column that asks for it, by what the server takes.
    const groups: Item[] = [];
    const held = state.group ?? [];
    const mine = held.find((g) => g.col === id);
    const regroup = (next: readonly ColumnGroup[]) => (): void => {
      const { group: _, ...rest } = state;
      commit(next.length ? { ...rest, group: next } : rest);
      announce(msgs.rowsGrouped(next.map((g) => defOf(g.col)?.header ?? g.col)));
    };
    for (const unit of pivot || (open && !mine && held.length >= (support?.group?.depth ?? 0)) ? [] : groupings(def)) {
      if ((mine && mine.unit === unit) || (open && !servedGroup(id, unit))) continue;
      const level: ColumnGroup = { col: id, ...(unit && { unit }) };
      groups.push([unit ? msgs.groupByUnit(unit) : msgs.groupByColumn, regroup(mine ? held.map((g) => (g === mine ? level : g)) : [...held, level])]);
    }
    if (mine && !pivot) groups.push([msgs.ungroup, regroup(held.filter((g) => g !== mine))]);
    const rows = [sorts, blanks, groups, places, hide].filter((g) => g.length).flatMap((g, i) => [...(i ? [separator()] : []), ...g.map(([label, run, name]) => menuItem(label, run, name))]);
    pop.open(anchor, 'menu', msgs.columnMenu(def.header), rows, backToCell);
  };

  /**
   * The set filter's values: those of the records the store has, or in range mode the column's `options` when it has
   * them. Each is labelled as the editor labels it, so a column whose `format` shows a name lists the names.
   */
  const openSetFilter = (def: Column<R>, button: HTMLButtonElement): void => {
    const seen = new Map<Scalar, string>();
    if (open) for (const v of def.options ?? []) seen.set(v, optionText(def, v));
    if (!seen.size) {
      for (const id of source.ids()) {
        const r = source.get(id);
        if (r === undefined) continue;
        // A column of several values lists each of them once, labelled as the editor labels one of its `options`.
        // A record with no value at all is the empty entry, which a plain column's empty cell makes the same way.
        if (def.values) {
          const vs = def.values(r);
          if (!vs.length && !seen.has(null)) seen.set(null, '');
          for (const v of vs) if (!seen.has(v)) seen.set(v, optionText(def, v, r));
          continue;
        }
        const v = def.value(r);
        if (!seen.has(v)) seen.set(v, screenText(def, v, r));
      }
    }
    // Names are listed in the order of the names. A value the locale writes (a number, a date, a time) keeps the
    // order of the value, which its text does not hold: `16.11.2026` comes before `19.10.2026` as text.
    const values = [...seen.keys()].sort(def.screen ? byText : (a, b) => byText(seen.get(a) ?? null, seen.get(b) ?? null));
    const f = filterOf(state, def.id);
    const chosen = new Set(f?.kind === 'set' ? f.values : values);
    const boxes = values.map((v) =>
      checkbox(seen.get(v) || msgs.empty, chosen.has(v), (input) => {
        if (input.checked) chosen.add(v);
        else chosen.delete(v);
        const next = chosen.size === values.length ? null : { kind: 'set' as const, values: values.filter((x) => chosen.has(x)) };
        commit(setFilter(state, def.id, next));
        labelSetButton(button, def.header, next ?? undefined, msgs);
      }),
    );
    pop.open(button, 'dialog', msgs.filterValues(def.header), boxes, () => button.focus({ preventScroll: true }));
  };

  const startKeyResize = (id: string): void => {
    const c = state.columns.find((x) => x.id === id);
    if (!c) return;
    setFocus({ row: HEAD, col: lay.cols.findIndex((x) => x.id === id) }, true);
    resizing = { id, from: c.width };
    drawHeaders();
  };

  /** Keys of the keyboard resize mode. Returns false (and leaves the mode) for any other key. */
  const resizeKey = (e: KeyboardEvent, r: { readonly id: string; readonly from: number }): boolean => {
    const def = defOf(r.id);
    const width = lay.widths[lay.index.get(r.id) ?? -1];
    if (!def || width === undefined) return false;
    if (MODIFIERS.has(e.key)) return true;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      commit(setWidth(state, def, width + (arrow(e.key) === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : RESIZE_STEP_PX)));
      return true;
    }
    resizing = null;
    if (e.key === 'Escape') commit(putWidth(state, def.id, r.from));
    drawHeaders();
    if (e.key !== 'Enter' && e.key !== 'Escape') return false;
    e.preventDefault();
    return true;
  };

  /** Keys of the keyboard fill mode. Any other key leaves the mode and returns false. */
  const fillModeKey = (e: KeyboardEvent, f: NonNullable<typeof filling>): boolean => {
    if (MODIFIERS.has(e.key)) return true;
    const step = FILL_ARROWS[arrow(e.key)];
    if (step && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      f.to = fillStep(f.from, f.to, step.down, step.grow);
      reveal(fillCorner(f.from, f.to));
      previewFill(f.from, f.to, f.before);
      const { to } = f;
      announce(msgs.fillTarget(to ? (to.down ? recordsBetween(derived.rows, f.from.bottom + 1, to.at).length : dataCols(f.from.right + 1, to.at).length) : 0, to?.down ?? true, rtl));
      return true;
    }
    if (e.key === 'Enter' && f.to) {
      e.preventDefault();
      filling = null;
      endFill(f.from, f.to, f.before);
      return true;
    }
    cancelFill();
    if (e.key !== 'Enter' && e.key !== 'Escape') return false;
    e.preventDefault();
    return true;
  };

  /** Header keys: sort, column menu, reorder. */
  const headerKey = (e: KeyboardEvent): boolean => {
    const def = lay.cols[focus.col];
    if (!def) return false;
    if (e.altKey && e.key === 'ArrowDown') openMenu(focus.col);
    else if (!pivot && (e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) commit(moveStep(state, def.id, arrow(e.key) === 'ArrowLeft' ? -1 : 1));
    else if ((e.key === 'Enter' || e.key === ' ') && def.id === SELECT_COLUMN) toggleAll();
    else if (e.key === 'Enter' || e.key === ' ') sortBy(focus.col, e.shiftKey);
    else return false;
    e.preventDefault();
    return true;
  };

  /** Keys while focus is on an editor inside a filter cell: Tab cycles the cell's editors, Escape returns to the cell. */
  const editorKey = (e: KeyboardEvent, cell: HTMLElement): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cell.focus();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const editors = [...cell.querySelectorAll<HTMLElement>('.fs-grid-fedit:not([hidden])')];
      const i = editors.indexOf(e.target as HTMLElement) + (e.shiftKey ? -1 : 1);
      editors.at(i % editors.length)?.focus();
    }
  };

  grid.addEventListener('scroll', sync, { passive: true });
  const resize = new ResizeObserver(sync);
  resize.observe(grid);
  // A theme change can change the density: lay rows out again at the new height. Colours and fonts follow by CSS alone.
  const unsubscribeTheme = onThemeChange(container, () => {
    const next = rowHeightOf();
    if (next === rh) return;
    rh = next;
    grid.style.setProperty('--fs-grid-rh', `${rh}px`);
    placeHeads();
    // The density sets the padding a measured row was measured with, so every height is taken again.
    measured.clear();
    rowAxis.setAxis(buildRowAxis(derived.rows.length));
    sizeBody();
    stamp++;
    sync();
    render();
  });

  grid.addEventListener('keydown', (e) => {
    if (!lay.cols.length) return;
    const target = e.target as HTMLElement;
    if (session?.wrap.contains(target)) return editKey(e);
    if (inContent(target)) return void detailKey(e);
    const fcell = target.closest<HTMLElement>('.fs-grid-fcell');
    if (fcell && fcell !== target) return editorKey(e, fcell);
    if (resizing && resizeKey(e, resizing)) return;
    if (filling && fillModeKey(e, filling)) return;
    if (e.altKey && e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.shiftKey && startKeyFill()) {
      e.preventDefault();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && commandKey(e)) {
      e.preventDefault();
      return;
    }
    if (detailKey(e)) return;
    if (moving && e.key === 'Escape') {
      e.preventDefault();
      return endMove();
    }
    if (focus.row === HEAD && headerKey(e)) return;
    const row = derived.rows[focus.row];
    if (ranking && row?.kind === 'record' && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      const to = e.altKey ? MOVES[arrow(e.key)] : undefined;
      if (to || (lay.cols[focus.col]?.id === MOVE_COLUMN && !e.altKey && (e.key === 'Enter' || e.key === ' '))) {
        e.preventDefault();
        return to ? stepRow(row.id, to) : openMoves(focus.row);
      }
    }
    if (row?.kind === 'record' && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      if (lay.cols[focus.col]?.id === DETAIL_COLUMN && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        return toggleDetail(row.id);
      }
      if ((e.key === 'ArrowDown' && focusDetail(focus.row)) || (e.key === 'ArrowUp' && focusDetail(focus.row - 1))) return e.preventDefault();
    }
    if ((e.key === 'Enter' || e.key === ' ') && !row && errorAt(focus.row) !== undefined) {
      e.preventDefault();
      range?.win.retry();
      return;
    }
    let key = NAV[arrow(e.key)];
    if (key && (e.ctrlKey || e.metaKey) && (key === 'Home' || key === 'End')) key = key === 'Home' ? 'CtrlHome' : 'CtrlEnd';
    if (key) {
      e.preventDefault();
      if (row?.kind === 'group' && ACROSS.has(key)) return;
      const from = focus.row;
      const at = moveFocus({ row: from + top, col: focus.col }, key, { rows: derived.rows.length + top + foot, cols: lay.cols.length, pageRows: pageRows(key) });
      const to = { row: at.row - top, col: at.col };
      const page = key === 'PageUp' || key === 'PageDown';
      if (e.shiftKey && cellSel && from >= 0) {
        if (to.row < 0 || to.row >= derived.rows.length) return;
        const r = span(anchorCell(), to);
        if (r) apply(putRange(sel, r, false));
        setFocus(to, true);
        if (page) paged = { from, to: focus.row };
        return;
      }
      setFocus(to, true);
      // Ctrl+End reaches the last row, so Ctrl+Home has to reach the first. Its focus target is the title row,
      // which sticks to the top and is already shown, so showing it moves nothing and the reader is left looking
      // at wherever they were. Only this key scrolls: a click on a title, a sort, a filter and a Tab into the
      // header all commit focus to the same row and must leave the view alone.
      if (key === 'CtrlHome') {
        scrollToY(0);
        sync();
      }
      if (page) paged = { from, to: focus.row };
      if (e.shiftKey && rowSel && from >= 0 && focus.row >= 0 && focus.row < derived.rows.length) apply(shiftRows(focus.row, from, false));
      else if (cellSel && !e.shiftKey) apply(clearRanges(sel));
    } else if (focus.row === -1 - over && fcell && (e.key === 'Enter' || e.key === 'F2')) {
      e.preventDefault();
      fcell.querySelector<HTMLElement>('.fs-grid-fedit:not([hidden])')?.focus();
    } else if ((e.key === ' ' || e.key === 'Enter') && row && (row.kind === 'group' || (row.hasChildren && focus.col === lay.tree))) {
      e.preventDefault();
      toggle(focus.row);
    } else if (e.key === ' ' && !e.shiftKey && row?.kind === 'record' && opens(lay.cols[focus.col], row.id) && editorName(lay.cols[focus.col] as ColumnDef<R>) === 'checkbox') {
      e.preventDefault();
      toggleCheck();
    } else if (e.key === ' ' && rowSel && row?.kind === 'record') {
      e.preventDefault();
      apply(e.shiftKey ? shiftRows(focus.row, focus.row, false) : flipRow(row.id));
    } else if (e.ctrlKey || e.metaKey || e.altKey) {
      return;
    } else if ((e.key === 'Enter' || e.key === 'F2') && startEdit(null)) {
      e.preventDefault();
    } else if ((e.key === 'Backspace' || e.key === 'Delete') && (clearRange() || startEdit(''))) {
      e.preventDefault();
    } else if ([...e.key].length === 1 && startEdit(e.key)) {
      e.preventDefault();
    }
  });

  // Firefox sends copy and paste to the body when focus is on an element that does not take text, such as a cell, so
  // the document listens and the grid acts while it holds focus.
  const copy = (e: ClipboardEvent): void => {
    const at = focused();
    if (!grid.contains(at) || isEditor(at) || inContent(at)) return;
    const cells = copyCells();
    if (!cells) {
      if (sel.ranges.length < 2) return;
      // Copies nothing: WebKit's own copy of an empty selection would empty the clipboard.
      e.preventDefault();
      announce(msgs.copyNeedsShape);
      return;
    }
    e.preventDefault();
    e.clipboardData?.setData('text/plain', toTsv(cells));
    e.clipboardData?.setData('text/html', toHtml(cells));
    announce(msgs.copied(cells.length, cells[0]?.length ?? 0));
  };
  const pasted = (e: ClipboardEvent): void => {
    const tsv = e.clipboardData?.getData('text/plain');
    const at = focused();
    if (!grid.contains(at) || isEditor(at) || inContent(at) || focus.row < 0 || !tsv || pivot) return;
    e.preventDefault();
    paste(tsv);
  };
  doc.addEventListener('copy', copy);
  doc.addEventListener('paste', pasted);

  /** The body cell an element is in, as a row and column id that survive re-derivation. */
  const afterOf = (t: Element): After => {
    const cell = t.closest('.fs-grid-cell');
    if (!cell?.parentElement) return null;
    const row = derived.rows[rowIndex(cell.parentElement)];
    const col = lay.cols[cell.classList.contains('fs-grid-group') ? focus.col : colOf(cell)];
    return row && col ? { row, col: col.id } : null;
  };

  /** The body cell a pointer event is on, when it is a cell that answers to a press. */
  const pressed = (t: Element): { readonly cell: Element; readonly at: CellFocus; readonly row: Extract<Row, { kind: 'record' }> } | null => {
    const cell = t.closest('.fs-grid-cell');
    if (!cell?.parentElement || cell.classList.contains('fs-grid-group') || t.closest('.fs-grid-toggle')) return null;
    const at = { row: rowIndex(cell.parentElement), col: colOf(cell) };
    const row = derived.rows[at.row];
    return row?.kind === 'record' ? { cell, at, row } : null;
  };

  /**
   * What the press now under way landed on, read by the click that ends it. A press selects nothing on a touch
   * screen: the browser may still turn the swipe into a scroll, and a click comes only when it did not. `anchor` is
   * the row the focus was on before the press, since by click time the press has moved it; `settled` says the cell
   * already held the focus, which makes the click the second press on it.
   */
  let press: { readonly at: CellFocus; readonly anchor: number; readonly touch: boolean; readonly settled: boolean } | null = null;

  /** Rows a press on `at` selects: the checkbox column toggles, elsewhere Shift extends and Ctrl/Cmd adds. */
  const selectRows = (e: MouseEvent, at: CellFocus, row: Extract<Row, { kind: 'record' }>, anchor: number): void => {
    const mod = e.ctrlKey || e.metaKey;
    if (lay.cols[at.col]?.id === SELECT_COLUMN) apply(e.shiftKey ? shiftRows(at.row, anchor, true) : flipRow(row.id));
    else apply(e.shiftKey ? shiftRows(at.row, anchor, mod) : mod ? flipRow(row.id) : selectOnly(sel, row.id));
  };

  if (sticky) {
    pinTop.append(stuckBox);
    // The copy takes no focus. A press goes to the group row it stands for, which comes into view under its own groups.
    for (const type of ['pointerdown', 'mousedown', 'dblclick', 'click'] as const)
      stuckBox.addEventListener(type, (e) => {
        e.stopPropagation();
        if (type === 'mousedown') e.preventDefault();
        const el = (e.target as Element).closest<HTMLElement>('[data-row]');
        if (type !== 'click' || !el || session) return;
        const row = Number(el.dataset.row);
        if ((e.target as Element).closest('.fs-grid-toggle')) toggle(row);
        setFocus({ row, col: focus.col }, true);
      });
  }

  body.addEventListener('pointerdown', (e) => {
    press = null;
    const t = e.target as Element;
    if (session?.wrap.contains(t) || detailOf(t)) return;
    if (session && e.button === 0) {
      // Keeps focus in the editor, so a rejected value leaves the user in it; the commit moves focus.
      e.preventDefault();
      commitEdit(afterOf(t));
      return;
    }
    cancelFill();
    if (e.button !== 0) return;
    const tog = t.closest('.fs-grid-toggle');
    if (tog) {
      // The chevron is a button, so a screen reader can press it. A pointer press still leaves the focus on the cell,
      // where it lands today and where a redraw can put it back: the button belongs to another row after one.
      e.preventDefault();
      tog.closest<HTMLElement>('.fs-grid-cell')?.focus({ preventScroll: true });
      return;
    }
    if (t === fillHandle) {
      // Keeps focus where it is: the drag ends on a different cell than the one pressed.
      e.preventDefault();
      startFill(e);
      return;
    }
    const on = pressed(t);
    if (!on) return;
    // As on a chevron: the focus goes to the cell, not to the button in it.
    if (t.closest('.fs-grid-grip,.fs-grid-open')) {
      e.preventDefault();
      (on.cell as HTMLElement).focus({ preventScroll: true });
    }
    if (lay.cols[on.at.col]?.id === DETAIL_COLUMN) return;
    if (lay.cols[on.at.col]?.id === MOVE_COLUMN) {
      moved = false;
      if (writable(on.row.id)) startMove(e, on.row.id);
      return;
    }
    press = { at: on.at, anchor: focus.row, touch: e.pointerType === 'touch', settled: focused() === on.cell };
    if (!(rowSel || cellSel)) return;
    // The checkbox column waits for the click: a screen reader's press sends one, and the box's own activation on it
    // would undo what this handler had selected, leaving the box showing the opposite of the selection.
    if (lay.cols[on.at.col]?.id === SELECT_COLUMN) return;
    if (cellSel) startRange(e, on.at);
    else if (!press.touch) selectRows(e, on.at, on.row, press.anchor);
  });

  /**
   * What a press settles once the browser has shown it was not a scroll. A finger selects rows here, not on the
   * press, so a swipe over a grid leaves the selection alone; the checkbox column always does, for the press above.
   * A second press on the cell that already held the focus opens its editor, which is what a double click does for a
   * mouse: no browser sends `dblclick` for a finger's double tap on a cell, nor for a screen reader's press.
   */
  body.addEventListener('click', (e) => {
    const t = e.target as Element;
    const was = press;
    press = null;
    if (session?.wrap.contains(t) || detailOf(t)) return;
    const on = pressed(t);
    if (!on) return;
    if (lay.cols[on.at.col]?.id === DETAIL_COLUMN) return toggleDetail(on.row.id);
    if (lay.cols[on.at.col]?.id === MOVE_COLUMN) {
      if (!moved) openMoves(on.at.row);
      moved = false;
      return;
    }
    // A screen reader's press reports no click count, and Firefox sends it without a `pointerdown` at all.
    const virtual = e.detail === 0;
    const fresh = was?.at.row === on.at.row && was?.at.col === on.at.col ? was : null;
    const finger = virtual || fresh?.touch === true;
    const checkbox = lay.cols[on.at.col]?.id === SELECT_COLUMN;
    if ((rowSel || cellSel) && (checkbox || (!cellSel && finger))) {
      selectRows(e, on.at, on.row, fresh?.anchor ?? focus.row);
      // A screen reader presses the box itself, and the browser flips it as part of the click. The column's state is
      // what the box shows, so it is written again here, after the selection settled. Not `preventDefault`: that
      // puts the box back to what it was before the click, and does so after this listener has drawn it.
      if (t.classList.contains('fs-grid-check')) (t as HTMLInputElement).checked = picked(on.row.id);
    }
    if (finger && !checkbox && (fresh ? fresh.settled : virtual)) {
      setFocus(on.at, true);
      startEdit(null);
    }
  });

  // Pointer focus lands on a cell or a filter editor natively; adopt its cell as the active cell.
  grid.addEventListener('focusin', (e) => {
    const detail = detailOf(e.target);
    if (detail) {
      const row = derived.indexOf(idOfDetail(detail) as Id);
      if (row >= 0 && row !== focus.row) setFocus({ row, col: focus.col }, false);
      return;
    }
    const cell = (e.target as Element).closest('.fs-grid-cell');
    const rowEl = cell?.parentElement;
    if (!cell || !rowEl) return;
    const row = rowEl === head ? HEAD : rowEl === filterRow ? -1 - over : rowEl === footRow ? (over ? -1 : derived.rows.length) : rowIndex(rowEl);
    const col = cell.classList.contains('fs-grid-group') ? focus.col : colOf(cell);
    if (row !== focus.row || col !== focus.col) setFocus({ row, col }, false);
  });

  body.addEventListener('dblclick', (e) => {
    const t = e.target as Element;
    const cell = t.closest('.fs-grid-cell');
    if (session?.wrap.contains(t) || detailOf(t) || !cell?.parentElement || cell.classList.contains('fs-grid-group') || t.closest('.fs-grid-toggle')) return;
    setFocus({ row: rowIndex(cell.parentElement), col: colOf(cell) }, true);
    startEdit(null);
  });

  if (options.onOpen) {
    const onOpen = options.onOpen;
    /** A gesture inside one of these opens nothing: it is typing, or a control the app or the grid drew in the cell. */
    const INSIDE = 'input,select,textarea,button,a[href],.fs-grid-editor';
    /** The record a gesture opens: the one a body row holds. Undefined on a header, a group row, or a row not arrived. */
    const openHit = (t: Element | null): Id | undefined => {
      if (!t || detailOf(t) || (t as HTMLElement).isContentEditable || t.closest(INSIDE)) return undefined;
      const cell = t.closest('.fs-grid-cell');
      if (!cell?.parentElement || !body.contains(cell)) return undefined;
      const row = derived.rows[rowIndex(cell.parentElement)];
      return row?.kind === 'record' ? row.id : undefined;
    };
    /** Reports the open, and keeps the gesture from the grid's own handlers for it once the app took it. */
    const open = (e: Event): void => {
      const id = openHit(e.target as Element);
      const record = id === undefined ? undefined : (source.get(id) as R | undefined);
      if (id === undefined || record === undefined) return;
      onOpen({ id, record, part: 'row', event: e });
      if (e.defaultPrevented) e.stopPropagation();
    };
    // Capture on the grid, so one listener answers once and runs before the cell editor and the branch toggle the
    // same gesture would otherwise open.
    grid.addEventListener('dblclick', open, true);
    grid.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.defaultPrevented) return;
        open(e);
      },
      true,
    );
  }

  grid.addEventListener('focusout', () => {
    if (!filling) return;
    queueMicrotask(() => {
      if (!grid.contains(focused())) cancelFill();
    });
  });

  /** The last focus event acted on, so a move that reaches both the grid's root and the document is read once. */
  let readFocus: Event | null = null;
  /**
   * Focus leaving the editor for anywhere else commits it in place. Checked after the event, since moving the edit
   * cell during a redraw blurs the editor for a moment and gives it focus back.
   */
  const editorFocus = (e: FocusEvent): void => {
    const open = session;
    if (!open || readFocus === e) return;
    readFocus = e;
    const from = sourceOf(e);
    if (!from || !inEditor(from)) return;
    const moved = (to: Element | null): void => {
      if (session !== open || inEditor(to)) return;
      // Focus that left a part of the editor outside its box for nowhere means the kit closed its popup: the edit
      // stays and, a frame later, takes the focus nothing else took.
      if ((open.wrap.contains(from) && from.isConnected) || (to && to !== doc.body)) return commitEdit(null, false);
      requestAnimationFrame(() => {
        if (session !== open) return;
        const now = focused();
        if (!now || now === doc.body) focusEditor(open.control);
      });
    };
    // WebKit runs microtasks before the focus arrives, so where it goes is read from the event when the event says.
    // A host says nothing: it stands for whatever its shadow tree focuses next, so that is read once it settles.
    const to = e.relatedTarget as Element | null;
    if (to && !to.shadowRoot) moved(to);
    else queueMicrotask(() => moved(focused()));
  };
  /**
   * No browser reports the focus an element loses by being removed, so a kit that drops its open popup leaves the edit
   * waiting on a `focusout` that never comes. Focus arriving outside the editor ends the edit too, except on the edit
   * cell, which the grid focuses itself before it hands focus to an editor whose control may not exist yet.
   */
  const editorFocusIn = (e: FocusEvent): void => {
    const open = session;
    if (!open || readFocus === e) return;
    readFocus = e;
    const to = sourceOf(e);
    if (!to || inEditor(to) || open.wrap.parentElement?.contains(to)) return;
    queueMicrotask(() => {
      if (session === open && !inEditor(focused())) commitEdit(null, false);
    });
  };
  /** Where the focus listeners are while an edit is open. */
  let watching: readonly EventTarget[] = [];
  /**
   * Listens for the life of one edit session, on the grid's root as well as the document. The root is read when the
   * edit opens, since the grid may be put in a shadow root after it is created. A focus move inside one shadow tree
   * never reaches the document, and a popup of the editor may be drawn outside that tree, so both listen and the
   * first, innermost view of a move wins.
   */
  const watchFocus = (): void => {
    const root = grid.getRootNode();
    watching = root === doc ? [doc] : [root, doc];
    for (const node of watching) {
      node.addEventListener('focusout', editorFocus as EventListener);
      node.addEventListener('focusin', editorFocusIn as EventListener);
    }
  };
  function unwatchFocus(): void {
    for (const node of watching) {
      node.removeEventListener('focusout', editorFocus as EventListener);
      node.removeEventListener('focusin', editorFocusIn as EventListener);
    }
    watching = [];
    readFocus = null;
  }

  grid.addEventListener('click', (e) => {
    if (detailOf(e.target)) return;
    if ((e.target as Element).closest('.fs-grid-retry')) range?.win.retry();
    const rowEl = (e.target as Element).closest('.fs-grid-toggle')?.closest('[role=row]');
    if (rowEl && body.contains(rowEl)) toggle(rowIndex(rowEl));
  });

  const startResize = (e: PointerEvent, d: number): void => {
    const def = lay.cols[d] as ColumnDef<R>;
    const from = lay.widths[d] as number;
    const kept = state.columns.find((c) => c.id === def.id)?.width ?? from;
    const x0 = e.clientX;
    // Document listeners, not pointer capture: each width step rebuilds the header cell that holds the grip.
    track(e, {
      move: (ev) => commit(setWidth(state, def, from + (ev.clientX - x0) * sx)),
      cancel: () => commit(putWidth(state, def.id, kept)),
    });
  };

  const startDrag = (e: PointerEvent, d: number): void => {
    const id = (lay.cols[d] as ColumnDef<R>).id;
    const x0 = e.clientX;
    let drop: { readonly cell: HTMLElement; readonly id: string; readonly after: boolean } | null = null;
    const move = (ev: PointerEvent): void => {
      if (!dragged && Math.abs(ev.clientX - x0) < DRAG_START_PX) return;
      dragged = true;
      drop?.cell.removeAttribute('data-drop');
      drop = null;
      const from = lay.cols.findIndex((c) => c.id === id);
      const cell = rootOf(grid).elementFromPoint(ev.clientX, head.getBoundingClientRect().top + rh / 2)?.closest<HTMLElement>('[role=columnheader]');
      if (!cell || !head.contains(cell)) return;
      const t = colOf(cell);
      if (t === from || sideOf(t) !== sideOf(from)) return;
      const box = cell.getBoundingClientRect();
      const after = ev.clientX > box.left + box.width / 2 !== rtl;
      cell.dataset.drop = after ? 'after' : 'before';
      drop = { cell, id: (lay.cols[t] as ColumnDef<R>).id, after };
    };
    const clear = (): void => drop?.cell.removeAttribute('data-drop');
    track(e, {
      move,
      up: () => {
        clear();
        if (drop) commit(moveBeside(state, id, drop.id, drop.after));
      },
      cancel: clear,
    });
  };

  head.addEventListener('pointerdown', (e) => {
    const t = e.target as Element;
    const cell = t.closest('[role=columnheader]');
    if (e.button !== 0 || !cell || pivot) return;
    dragged = false;
    if (t.closest('.fs-grid-resizer')) startResize(e, colOf(cell));
    else if (!t.closest('.fs-grid-menu')) startDrag(e, colOf(cell));
  });

  head.addEventListener('click', (e) => {
    const t = e.target as Element;
    const cell = t.closest('[role=columnheader]');
    if (dragged || !cell || t.closest('.fs-grid-resizer')) return;
    if (t.closest('.fs-grid-menu')) openMenu(colOf(cell));
    else if (lay.cols[colOf(cell)]?.id === SELECT_COLUMN) toggleAll();
    else sortBy(colOf(cell), e.shiftKey);
  });

  head.addEventListener('dblclick', (e) => {
    const t = e.target as Element;
    const cell = t.closest('[role=columnheader]');
    const id = cell && lay.cols[colOf(cell)]?.id;
    if (id && t.closest('.fs-grid-resizer')) autosize(id);
  });

  const unsubscribe = source.subscribe(refresh);
  const unsubscribeAggregates = connection?.subscribe(reaggregate);
  // `complete` turns true after the full load's store change, so the local pivot looks again once it is.
  if (pivot && connection && !connection.complete) connection.ready.then(() => !destroyed && refresh(), () => {});
  adopt(pivot || !options.selection ? EMPTY_SELECTION : taken(options.selection));
  // Before the first layout and derive, so the first rows are already searched, and a refused search is said at once.
  const initialSearch = searchOf(options.search ?? null);
  if (initialSearch && refuses(initialSearch)) announce(msgs.cannotSearch);
  else search = initialSearch;
  relayout();
  refresh();
  live = true;
  // After `createGrid` returned, so the handler can reach the grid.
  if (paging) queueMicrotask(reportPage);

  const api: Grid<R> = {
    getRows: () => derived,
    getSelection: () => value,
    setSelection(next) {
      filling = null;
      const take = taken(next);
      const clipped = clipSelection(take.all ? { rows: [], anchor: take.anchor, ranges: take.ranges } : take, (id) => source.get(id) !== undefined, (id) => defs.some((c) => c.id === id));
      show(take.all ? { all: take.all, anchor: clipped.anchor, ranges: clipped.ranges } : clipped);
    },
    selectAll,
    setColumns(columns) {
      const next = withSelect(columns);
      plan = planOf(columns);
      defs = next;
      state = normalize(state);
      relayout();
      refresh();
    },
    setRowClass(next) {
      rowClass = next;
      stamp++;
      render();
    },
    setRowHeights(next) {
      if (pivot || next === heights) return;
      heights = next;
      relayout();
      relayoutRows();
    },
    setPinnedRows(next) {
      if (JSON.stringify(next) === JSON.stringify(pins)) return;
      pins = next;
      refresh();
      sync();
    },
    setOpenDetails(ids) {
      if (JSON.stringify(ids) !== JSON.stringify([...openIds])) setOpen(ids);
    },
    getOpenDetails: () => [...openIds],
    setPage(next) {
      const to = pivot ? null : pageOf(next);
      if (to?.page !== paging?.page || to?.size !== paging?.size) turnTo(to);
    },
    getPage: pageInfo,
    setSearch,
    findNext,
    getFound: foundNow,
    setQuery(next) {
      query = next;
      refresh();
    },
    focusCell(row, col) {
      if (!session) return setFocus({ row, col }, true);
      const r = derived.rows[row];
      const c = lay.cols[col];
      commitEdit(r && c ? { row: r, col: c.id } : null);
    },
    getColumnState: () => state,
    getView: () => ({ ...viewOf(state, query, pivot), ...(rowDetail && { openDetails: [...openIds] }), ...(paging && { page: paging }) }),
    setColumnState(next) {
      state = normalize(next);
      if (whereRefused) announce(msgs.whereRefused);
      relayout();
      refresh();
    },
    pinColumn(id, pin) {
      commit(setPin(state, id, pin));
    },
    getSheet(format, sheetOptions) {
      if (open) throw new Error('getSheet is not available in range mode: the grid holds only the loaded rows');
      const name = options.label ?? msgs.sheet;
      if (pivot) {
        if (refused || !pview) return { name, rows: [[refusal?.textContent ?? '']] };
        return pview.sheet({ name, ids: lay.cols.map((c) => c.id), widths: lay.widths, left: lay.left, bands: placed, rows: derived.rows }, format);
      }
      return sheetOf(
        {
          name,
          shown: lay.cols.flatMap((c) => (TOOLS.has(c.id) ? [] : [c.id])),
          column(id) {
            const col = TOOLS.has(id) ? undefined : defs.find((c) => c.id === id);
            const setting = state.columns.find((c) => c.id === id);
            return col && setting ? [col, setting] : undefined;
          },
          treeId: treeId(),
          derived: whole,
          totalsOnTop: over === 1,
          get: (id) => source.get(id) as R,
          groupBy,
          messages: msgs,
        },
        format,
        sheetOptions,
      );
    },
    getPivotRefusal: () => (refused === 'partial-data' || refused === 'too-large' ? refused : null),
    getPivotSeries: () => (pview && !refused ? pview.series() : NO_SERIES),
    getPivotFilter(row, col) {
      const r = derived.rows[row];
      const line = r?.kind === 'record' ? String(r.id) : pview?.total && row === derived.rows.length ? pview.total.id : undefined;
      const c = lay.cols[col];
      const cell = pview && !refused && line !== undefined && c ? pview.behind(line, c.id) : null;
      if (!cell) return null;
      const own = Object.entries(state.filters).map(([key, filter]): FilterNode => ({ kind: 'condition', key, filter }));
      const where: FilterNode = { kind: 'and', nodes: [...own, ...(state.where?.kind === 'and' ? state.where.nodes : state.where ? [state.where] : []), ...cell.nodes] };
      if (pview === sentView) return where;
      // A field may be read one way by the pivot and another by a filter, so the records are counted.
      const keep = queryOf(defs, { ...state, filters: {}, where }, query, zone).filter!;
      let n = 0;
      for (const id of options.source.ids()) {
        const record = options.source.get(id);
        if (record !== undefined && keep(record)) n++;
      }
      return n === cell.count ? where : null;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      asked?.stop.abort();
      unsubscribe();
      unsubscribeAggregates?.();
      range?.stop();
      releaseAll();
      session?.control.destroy?.();
      session = null;
      resize.disconnect();
      gauge.disconnect();
      detailGauge.disconnect();
      for (const d of details.values()) d.view.unmount?.();
      headGauge.disconnect();
      cancelAnimationFrame(headFramed);
      unsubscribeTheme();
      doc.removeEventListener('copy', copy);
      doc.removeEventListener('paste', pasted);
      unwatchFocus();
      endGesture?.();
      pop.el.remove();
      liveRegion.remove();
      refusal?.remove();
      again?.remove();
      grid.remove();
    },
  };
  // A Gantt conflict question that saves a refused cell edit ends its editor; not public API.
  Object.defineProperty(api, Symbol.for('flowact.grid.cancelEdit'), { value: () => void dispatch({ type: 'cancel' }) });
  /** The rows on the screen now, the pinned ones too. */
  const seenRows = (): number[] => {
    const at = rowPos();
    const kept = new Set(stuckNow().map((s) => s.row));
    const [y0, y1] = [at + pinnedTop() + kept.size * rh, at + rowViewport() - pinnedBottom()];
    return derived.rows.flatMap((_, i) => (isPinned(i) || kept.has(i) || (rowTop(i) < y1 && rowTop(i + 1) > y0) ? [i] : []));
  };
  STATE.set(api, () => [grid, lay, source, rh, placed, pview, refusal, foot, { ...query, ...(groupBy && { groupBy }) }, staleShown, msgs, open, options.locale, heights, over, seenRows, whole] satisfies GridState<R> as unknown as GridState<unknown>);
  return api;
}
