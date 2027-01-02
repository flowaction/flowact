/**
 * Framework-free data grid. Rows come from deriveRows (records with tree levels, full-width group
 * rows). One scroll container virtualizes rows on a fixed axis and unpinned columns on a measured
 * axis; the header rows and pinned columns are CSS sticky inside it, so nothing syncs scroll
 * positions in script. ARIA and keyboard follow the APG grid and treegrid patterns, with the
 * header rows as the first rows of the grid and the summary row, when a column has an aggregate, as the last.
 */
import { deriveRows, historyKey, refuseWhere, sameValue, type BucketUnit, type ColumnFilter, type ComputeRequest, type ComputeResult, type Connection, type DerivedRows, type GroupLevel, type FilterNode, type FilterSupport, type Id, type QuerySupport, type Row, type RowBranch, type RowQuery, type RowSource, type RowWindow, type Scalar, type ServerQuery } from '@flowact/data';
import type { MenuInfo, OpenInfo } from '@flowact/dom';
import { activeIn, announce as sayIn, placeInOrder, rootOf, dropFirstView, watchMenu } from '@flowact/dom/internal';
import type { Sheet } from '@flowact/export';
import { AmbiguousTimeError, type DateTextOptions } from '@flowact/time';
import { DEFAULT_MESSAGES as TIME_MESSAGES, type TimeEditorMessages, type TimeEditorOptions } from '@flowact/time-editor';
import { MAX_EXTENT_PX, ROW_OVERSCAN_PX, axisExtent, createScrollAxis, createScrollCap, fixedAxis, itemAt, itemStart, measuredAxis, mountIndices, moveFocus, type Axis, type CellFocus, type NavKey, type ScrollAxis, type ScrollCap } from '@flowact/virtual';
import type { Branches } from './branches.ts';
import type { Calculate, Calculation, GridCalculated } from './calculated.ts';
import { bandDepth, bandsOf, cycleSort, datedState, filterOf, flexed, groupings, localRead, localText, moveBeside, moveStep, normalizeState, optionText, plainNumber, queryOf, resolveColumn, screenText, putWidth, setFilter, setHidden, setPin, setWidth, TEXT_OPS, whereRefusal, type CellView, type Column, type ColumnDef, type ColumnGroup, type ColumnSetting, type ColumnState, type Pin } from './columns.ts';
import { IDLE, transition, type EditEvent, type EditState } from './edit.ts';
import { DEFAULT_EDITOR, EDITORS, type CellEditor, type EditorFactory } from './editors.ts';
import { FILTER_STYLE, filterEditors, labelSetButton } from './filters.ts';
import { SET_FILTER_STYLE, setFilterList } from './set-filter.ts';
import { datesOf, groupLevels } from './group.ts';
import { DEFAULT_MESSAGES, type BandMessages, type CalculatedMessages, type FormatDialogMessages, type FormatMessages, type GridFound, type GridMessages, type PivotTopMessages } from './messages.ts';
import { NO_SERIES, PIVOT_ROWS, type GridPivot, type GridPivotEngine, type PivotBand, type PivotLine, type PivotPlan, type PivotSeries, type PivotView, type pivotPlan } from './pivot.ts';
import type { FormatEngine, GridFormatRules } from './format-rules.ts';
import { createPopup, type Popup } from './popup.ts';
import { aggText, groupLabel, sheetOf, text, type SheetFormat, type SheetOptions, type SheetView } from './sheet.ts';
import { foldsOf, pivotOf, STATE, viewOf, type GridState, type GridView } from './state.ts';
import { placeRows, type GridPage, type GridPageInfo, type GroupTotals, type PinnedRows } from './rows.ts';
import type { RowOrder } from './order.ts';
import { EMPTY_SELECTION, clearRanges, clipSelection, copyBlock, extendRows, fillValues, flipExcept, parseByType, parseTsv, putRange, rangeBetween, recordsBetween, rectOf, selectionOf, selectOnly, setRows, toHtml, toTsv, toggleRow, type CellRange, type GridQuerySelection, type GridSelection, type GridSelectionInput, type Positions, type Rect } from './selection.ts';
import type { BandEngine, GridBands } from './parts/bands.ts';
import { gridClipboard, type GridClipboard } from './parts/clipboard.ts';
import { rowDetails } from './parts/details.ts';
import { rowEditing, type ManyEditors } from './parts/row-edit.ts';
import { foldColumns } from './parts/folded.ts';
import { rowMoves } from './parts/moves.ts';
import { flashing } from './parts/flash.ts';
import type { GridNotes, NotesPart } from './parts/notes.ts';
import { rowNumbers } from './parts/numbers.ts';
import { cellSpans } from './parts/spans.ts';
import { gridPages, pageOf } from './parts/pages.ts';
import type { pivotRows } from './parts/pivot.ts';
import { cellRanges } from './parts/ranges.ts';
import { gridSearch } from './parts/search.ts';
import { serverRows } from './parts/server.ts';
import { pageScroll } from './parts/page-scroll.ts';
import { stickyGroups } from './parts/sticky.ts';
import { selectionSummary, type SelectionSummary } from './parts/summary.ts';
import { groupTotals } from './parts/totals.ts';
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
/** Id of the column `rowNumbers` adds. It is in the column state like any column. */
export const NUMBER_COLUMN = 'fs-number';
/** The columns the grid adds itself: they hold no value of the record, so nothing sorts, copies, edits or exports them. */
export const TOOLS: ReadonlySet<string | undefined> = new Set([NUMBER_COLUMN, MOVE_COLUMN, SELECT_COLUMN, DETAIL_COLUMN]);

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
  /** Display column: start-pinned, then unpinned, then end-pinned visible columns. */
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
   * Lets record rows be taller than `rowHeight` (`setRowHeights`). Without it every row is `rowHeight` tall. Measured
   * rows need at least one column with `wrap`; a row with no wrapping content stays at `rowHeight`. Promised up to
   * 100,000 rows. The Gantt does not take it: its chart draws on a fixed row height.
   */
  readonly rowHeights?: RowHeights<R>;
  /** Accessible name of the grid. */
  readonly label?: string;
  /** Replaces some or all of `DEFAULT_MESSAGES`. Read when the grid is created. */
  readonly messages?: Partial<GridMessages & CalculatedMessages & BandMessages & PivotTopMessages & FormatMessages & FormatDialogMessages>;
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
  /** Click, Ctrl/Cmd+click, Shift+click, Shift+Up/Down, and Space select rows. With `cellSelection` on, clicks select cells and rows are picked through the checkbox column and Space. Default: on with a `selection` or an `onSelectionChange`, unless `cellSelection` is on. */
  readonly rowSelection?: boolean;
  /** Adds a start-pinned checkbox column (`SELECT_COLUMN`) whose header checkbox selects every row that passes the filters. Turns on `rowSelection`. */
  readonly checkboxSelection?: boolean;
  /**
   * Lets the user put rows in an order that is kept in a field of the record. Adds a start-pinned column of handles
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
   * Shows the aggregates of each group under their own columns, in place of one text after the group's name: `'header'`
   * in the group row, `'footer'` in a row after the group while it is open and in the group row while it is shut, and
   * `'both'` in both. The row after a group is a `group` row of `getRows()` with `footer` set.
   */
  readonly groupTotals?: GroupTotals;
  /**
   * Adds a start-pinned column (`NUMBER_COLUMN`) that numbers the records as they are shown, from 1: after the sort, the
   * filters and the folding, and on over the pages. A group row has no number. Not in a pivot.
   */
  readonly rowNumbers?: boolean;
  /**
   * Marks a cell for a second and a half when its value changes from outside: the server, another view, an undo, or the
   * app's own code, and not what the user does in this grid. A ring, a tint, and an arrow for a number that rose or
   * fell. Nobody who asks the system for less motion gets the marks. The change of the focused cell is also said in the
   * live region. Not in a pivot.
   */
  readonly flashChanges?: boolean;
  /**
   * Notes the user reads, writes, and deletes on single cells, kept in the record: pass `gridNotes({ read, write })`.
   * A cell with a note has a mark in its corner. Not in a pivot. Read when the grid is created.
   */
  readonly notes?: GridNotes<R>;
  /**
   * `gridCalculated()`: lets the user make columns out of the others, from the column menu. They are kept in
   * `ColumnState.calculated`; without this option the grid leaves those of a saved state out.
   */
  readonly calculatedColumns?: GridCalculated;
  /**
   * `gridFormatRules()`: gives cells a look by the rules of `ColumnState.formatRules`, in a pivot too; without this
   * option the grid leaves those of a saved state out. With `dialog: formatRulesDialog` the user makes them from the
   * column menu. Read when the grid is created.
   */
  readonly formatRules?: GridFormatRules;
  /**
   * `gridBands()`: lets the user collapse a header band (`ColumnDef.headerBands`) to the columns that stand for it
   * (`ColumnDef.bandShow`), and move a band with its columns. What is collapsed is kept in
   * `ColumnState.collapsedBands`; without this option the grid leaves that of a saved state out. Not in a pivot.
   */
  readonly bands?: GridBands;
  /**
   * Makes the grid as tall as its rows and leaves the scrolling to the page, or to the nearest element around the grid
   * that scrolls. The header sticks to the top of the page, `--fs-grid-page-top` under it, and the summary row to the
   * bottom. Only the rows on the screen are drawn.
   */
  readonly autoHeight?: boolean;
  /**
   * Draws an area of the app's own under a record's row, as tall as its content. Adds a start-pinned column of buttons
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
  /**
   * Edits a whole row at once: the keys, the double click and the second tap that open a cell's editor open one in
   * every cell of the row that takes an edit, those of columns left out by `priority` in the row's detail. Tab goes
   * through them, Enter or focus leaving the row writes every changed cell as one undo step, and Escape gives them all
   * back. A value its column refuses writes nothing and keeps the row open. Space still toggles a checkbox cell by
   * itself. Default: one cell at a time. `Grid.editRow` opens a row either way.
   */
  readonly rowEditing?: boolean;
  /** Controlled selection: the grid shows this and reports gestures through `onSelectionChange` without applying them; call `setSelection` to apply. */
  readonly selection?: GridSelectionInput;
  readonly onSelectionChange?: (selection: GridSelection | GridQuerySelection) => void;
  /**
   * The user asks to open a record: a double click or Ctrl/Cmd+Enter on one of its cells, reported once per gesture
   * with `part: 'row'`. `preventDefault()` on the event stops what the grid itself does with that gesture. Without
   * this option nothing changes.
   */
  readonly onOpen?: (open: OpenInfo<R>) => void;
  /**
   * The user asks for a menu on a record: a right click, a long press lifted in place, or Shift+F10 or the menu key on
   * one of its cells, reported once per gesture with `part: 'row'`. The app draws the menu at `x` and `y`.
   */
  readonly onMenu?: (menu: MenuInfo<R>) => void;
  /** What a copy holds besides the cells, and whether cells can be cut. Default: a copy holds the cells, and nothing is cut. */
  readonly clipboard?: GridClipboard;
  /**
   * Shows the count, sum, average, minimum and maximum of the numbers in the selected cells in a line under the rows.
   * The app can show them in a place of its own with `onSelectionSummaryChange`. For `cellSelection`.
   */
  readonly selectionSummary?: boolean;
  /** The numbers in the selected cells changed, by the selection or by the data. Null when no cell is selected. Once a frame at most, with or without `selectionSummary`. */
  readonly onSelectionSummaryChange?: (summary: SelectionSummary | null) => void;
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
  readonly timeEditorMessages?: Partial<TimeEditorMessages>;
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
  /** First day of a row in the cell editors' date grid (`dateGrid`): 0 Sunday to 6 Saturday. Other values throw RangeError. Default: 1, Monday. */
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
   * Read-only: no editing, paste, selection, or column move, and a resize only with `pivotResize`; copy takes the focused cell's text. Over 1,000,000
   * cells the grid shows `messages.pivotTooLarge` in place of the table. Checked when the grid is created and by `setColumns`: a level or
   * value that does not fit the columns throws RangeError. Needs `pivotEngine`: without it, creating the grid throws
   * RangeError. With `loadComputed` the server computes it. Without, or when it answers null, the grid computes it
   * from the store, but not while the store lacks records: in range mode, or before a full load arrives, it shows
   * `messages.pivotPartialData` in place of the table (`getPivotRefusal` gives 'partial-data').
   */
  readonly pivot?: GridPivot;
  /**
   * Lets the user set the widths of a pivot's columns, as those of any grid: the grip, the keyboard, and the column
   * menu. They are in the column state (`getColumnState`, `onColumnStateChange`, `getView`) by the pivot's column ids, and
   * `columnState`, `view`, and `setColumnState` restore them. The widths of columns a filter takes away wait for them.
   */
  readonly pivotResize?: boolean;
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
   * Applies a selection, or a plain list of row ids, dropping ids that no longer exist. A `GridQuerySelection` becomes an empty row selection
   * unless the grid is in range mode with `selectAll: 'query'` and its window answers with the same records: its
   * filters, `where`, search and zone must be the window's, while another sort holds the same records and is taken,
   * carrying the query the grid sends now. Does not fire `onSelectionChange`.
   */
  setSelection(selection: GridSelectionInput): void;
  /**
   * Selects what Ctrl/Cmd+A selects and reports it through `onSelectionChange`, like the key (a controlled grid only
   * reports it): with `cellSelection`, one range over every shown record and data column; with row selection, every
   * record past the filters, collapsed ones included, or in range mode the rows received for the current query, or
   * the query itself with `selectAll: 'query'`. Does nothing without a selection mode.
   */
  selectAll(): void;
  /** What the numbers in the selected cells add up to now. Null when no cell is selected. */
  getSelectionSummary(): SelectionSummary | null;
  /**
   * Copies what Ctrl/Cmd+C copies, for a button of the app's own, which a user without a keyboard needs. `headers` is that
   * of `clipboard` unless given, and `cut` clears the cells once they are copied. Call it from a click: browsers
   * give the clipboard to nothing else. False when there is nothing to copy or the browser refuses, and nothing is then cleared.
   */
  copy(options?: GridClipboard): Promise<boolean>;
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
  /**
   * Opens the editors of every cell of this record's row that takes an edit, as `rowEditing` does for the user's keys,
   * with the focus in column `col` or in the first of them. An edit that is open is written first. False when no cell
   * takes an edit, no row shows the record, or the open edit holds a value its column refuses or still checks.
   */
  editRow(id: Id, col?: string): boolean;
  /**
   * Opens the note of a cell, as Shift+F2 does: for writing where it may be changed, else for reading. For a menu of the
   * app's own, which a finger needs to put a note on a cell that has none. False without `notes`, when no cell shows
   * the record and column, or when there is no note to read and none may be written.
   */
  openNote(id: Id, col: string): boolean;
  /** Moves the active cell (clamped), scrolls it into view, and focuses it. An open cell edit commits first; focus moves once the value is written. */
  focusCell(row: number, col: number): void;
  /**
   * Scrolls the row of this record into view, turning to its page first. Focus and the scroll sideways stay. False
   * when no row shows the record: filtered out, in a collapsed parent or group, or not loaded.
   */
  scrollToRecord(id: Id): boolean;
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
  /** Unpinned columns, offsets from the end of the start-pinned block. */
  readonly center: Axis;
  /** Sticky offset of a pinned column from its own edge. */
  readonly stick: readonly number[];
  /** Display column of the tree column, -1 when hidden. */
  readonly tree: number;
  /** Display column by column id. */
  readonly index: ReadonlyMap<string, number>;
  /** The columns left out because the grid is too narrow, in display order. */
  readonly folded: readonly Column<R>[];
}

/** No column left out. */
const NONE: ReadonlySet<string> = new Set();

function layoutOf<R>(defs: readonly Column<R>[], settings: readonly ColumnSetting[], treeId: string | undefined, view = 0, gone = NONE): Layout<R> {
  const byId = new Map(defs.map((d) => [d.id, d]));
  // A pivot's state also names columns its view lacks (their pins and sort wait for the view that shows them).
  const all = settings.filter((c) => !c.hidden && byId.has(c.id));
  const shown = gone.size ? all.filter((c) => !gone.has(c.id)) : all;
  const folded = gone.size ? all.flatMap((c) => (gone.has(c.id) && !TOOLS.has(c.id) ? [byId.get(c.id) as Column<R>] : [])) : [];
  const cols = shown.map((c) => byId.get(c.id) as Column<R>);
  const widths = flexed(cols, shown.map((c) => c.width), view);
  const left = shown.filter((c) => c.pin === 'start').length;
  const right = cols.length - shown.filter((c) => c.pin === 'end').length;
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
  return { cols, widths, left, right, leftWidth, rightWidth, center: measuredAxis(widths.slice(left, right)), stick, tree, index, folded };
}

/** One recycled row element. Cells are keyed by display column, so the focused cell is never repurposed. */
export interface Slot {
  readonly el: HTMLElement;
  readonly cells: Map<number, HTMLElement>;
  /** The single full-width cell while the slot shows a group row. */
  group: HTMLElement | null;
  /** Value of the grid's `stamp` when last drawn. */
  stamp: number;
  /** A second drawing of a row that is also in its place, which takes no editor. */
  readonly copy?: true;
}

/** Where the editor of a column left out of a narrow grid opens: in the row's detail, not in a cell. */
interface Spot<R> {
  readonly id: Id;
  readonly def: Column<R>;
  readonly box: HTMLElement;
  readonly done: (focus: boolean) => void;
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
interface Session extends Editor {
  /** The cell's value as last seen, to notice a write from elsewhere. */
  seen: Scalar;
  /** Set when the editor is not in a cell. */
  readonly spot: { readonly box: HTMLElement; readonly done: (focus: boolean) => void } | undefined;
  /** Set while a whole row is edited: its editors, of which `wrap`, `control` and `msg` give the one with the focus. */
  readonly many?: ManyEditors;
}

/** A cell's editor in its box, and the note under it. */
export interface Editor {
  readonly wrap: HTMLElement;
  readonly control: CellEditor;
  readonly msg: HTMLElement;
}

/** The cells a copy takes, and their text with the headers above it when asked for. */
export interface Copied<R> {
  readonly rows: readonly Id[];
  readonly cols: readonly Column<R>[];
  readonly cells: readonly (readonly string[])[];
}

export type CellWrite<R> = { readonly id: Id; readonly def: Column<R>; readonly value: Scalar };

// A horizontal wheel step is as long as a vertical one, so columns get the same overscan.
const COLUMN_OVERSCAN = ROW_OVERSCAN_PX;
export const INDENT_PX = 16;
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
export const DRAG_START_PX = 5;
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
const NATIVE_DATE = 'input:is([type=date],[type=datetime-local])';
/** What digits of a date are typed into: the browser's own date input, or a section of `segmentedInput`. */
const DATE_SECTION = `${NATIVE_DATE},.fs-segments>input`;

/** A modifier pressed on its own keeps the keyboard resize mode, so Shift+Arrow reaches it. */
export const MODIFIERS: ReadonlySet<string> = new Set(['Shift', 'Control', 'Alt', 'Meta']);
/** In a right-to-left grid the horizontal arrows swap, so each key moves the way it points on screen. */
const FLIP: Readonly<Record<string, string>> = { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' };
/** A drag this close to an edge of the scrolling area scrolls the grid, faster the further past. */
const EDGE_PX = 32;
const EDGE_MAX_STEP_PX = 24;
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
.fs-grid-row[aria-selected=true]>.fs-grid-cell:first-child{box-shadow:inset var(--fs-selection-bar,0px) 0 0 var(--fs-selection-line,var(--fs-primary)),inset 0 var(--fs-selection-outline,0px) 0 var(--fs-selection-line,transparent),inset 0 calc(-1 * var(--fs-selection-outline,0px)) 0 var(--fs-selection-line,transparent)}
.fs-grid[dir=rtl] .fs-grid-row[aria-selected=true]>.fs-grid-cell:first-child{box-shadow:inset calc(-1 * var(--fs-selection-bar,0px)) 0 0 var(--fs-selection-line,var(--fs-primary)),inset 0 var(--fs-selection-outline,0px) 0 var(--fs-selection-line,transparent),inset 0 calc(-1 * var(--fs-selection-outline,0px)) 0 var(--fs-selection-line,transparent)}
.fs-grid-cell[data-numeric]{font-variant-numeric:var(--fs-numeric)}
.fs-grid-editor>:is(input:not([type=checkbox]),select,textarea){padding:0 8px;border:var(--fs-field-border-width,1px) solid var(--fs-field-focus-border,var(--fs-ring,#2563eb));border-radius:var(--fs-radius-field,4px);background:var(--fs-field-bg,var(--fs-input,Field));color:var(--fs-fg,FieldText);box-shadow:var(--fs-field-focus,none);font-variant-numeric:tabular-nums;outline:none}
.fs-grid-editor>textarea{padding-block:6px}
.fs-grid-row>.fs-grid-cell[data-range]{background:var(--fs-grid-range-bg,var(--fs-selection,#dde7fd))}
.fs-grid-check{margin:0;pointer-events:none;accent-color:var(--fs-primary)}
.fs-grid-cell[data-merge-next]{border-bottom-color:transparent}
/* Unseen, not gone: a reader still finds the value in every cell. */
.fs-grid-cell[data-merge-under]:not(:focus,[data-found],[data-editing]){color:transparent}
.fs-grid-cell[data-merge-under]:not(:focus,[data-found],[data-editing])>:not(.fs-grid-fill){opacity:0}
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
.fs-grid-cell.fs-grid-band{overflow:clip;border-inline-start:1px solid var(--fs-grid-line,var(--fs-border,#e4e4e7))}
.fs-grid-band>span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.fs-grid-band:not([data-pin])>span{position:sticky;left:var(--fs-grid-lw)}
.fs-grid[dir=rtl] .fs-grid-band:not([data-pin])>span{left:auto;right:var(--fs-grid-lw)}
/* A finger. Text under 16px makes iOS Safari zoom the page in when a field takes focus and never zoom back out, so
   every field the grid owns is at least that big. The resize grip, 6px for a mouse, grows to the 24px a fingertip
   needs, and the header's end padding grows with it so the grip covers no part of the column menu button: the cell
   clips what hangs outside it, so the grip cannot straddle the column edge instead. */
@media (pointer:coarse){.fs-grid :is(input,select,textarea),.fs-grid-pop :is(input,select,textarea){font-size:max(16px,1em)}
.fs-grid-head .fs-grid-cell{padding-inline-end:${COARSE_RESIZER_PX}px}
.fs-grid-resizer{width:${COARSE_RESIZER_PX}px}}
@media (forced-colors:active){.fs-grid-row[aria-selected=true]>.fs-grid-cell{forced-color-adjust:none;background:Highlight;color:HighlightText}}
`;
/**
 * The grid's rules after the primitives they fit, and the default tokens on the document, so a page without a theme
 * shows the `clean` look. The icon rules go before `BASE_CSS`, whose icon size and stroke win.
 */
function adoptGridStyle(container: HTMLElement): void {
  adoptStyle(container.ownerDocument.documentElement, TOKENS_CSS);
  for (const css of [ICON_STYLE, BASE_CSS, FIELD_CSS, MENU_CSS, SURFACE_CSS, FILTER_STYLE, SET_FILTER_STYLE, STYLE]) adoptStyle(container, css);
}
// Limit: every sticky pinned cell is its own composited layer (104 on the demo page). The 4x CPU
// scroll gate passes, with occasional 33 to 50 ms frames that do no page work. One sticky block per
// row and side would halve the layers if a page with more pinned columns starts failing the gate.

/**
 * Sets `el`'s text, reusing its one text node. Assigning textContent replaces the node even when the
 * text is the same, and a horizontal scroll redraws every mounted row, so each cell would be laid out
 * and painted again.
 */
export const setText = (el: Node, s: string): void => {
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
export function partOf(root: Element, el: Element | null, owns?: (el: Element) => boolean, seen = new Set<Element>()): boolean {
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

export const sameRow = (a: Row | undefined, b: Row | undefined): boolean =>
  a === b || (a?.kind === 'record' && b?.kind === 'record' && a.id === b.id) || (a?.kind === 'group' && b?.kind === 'group' && a.key === b.key && a.footer === b.footer);
/**
 * The values of the last copy from a grid of this page, by the text it put on the clipboard. A `format` leaves out digits
 * (`€2,001.00` for 2001.004), so the text alone does not hold the value. Only the last one, and only the cells copied.
 */
let lastCopy: { readonly text: string; readonly values: readonly (readonly Scalar[])[] } | undefined;
/** Windows gives a copied text back with its own line ends. */
const sameLines = (text: string): string => text.replace(/\r\n?/g, '\n');

/** One collator: `localeCompare` with options takes ten times as long over 10,000 values. */
const collator = new Intl.Collator(undefined, { numeric: true });
const byText = (a: Scalar, b: Scalar): number => collator.compare(text(a), text(b));

export function flip<T>(set: ReadonlySet<T> | undefined, value: T): ReadonlySet<T> {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

/** Keeps `cells` equal to `want` (ascending display columns) in DOM order, after `first` if given, inserting new cells without moving existing ones. */
export function syncCells(row: HTMLElement, cells: Map<number, HTMLElement>, want: readonly number[], make: (d: number) => HTMLElement, drop?: (c: HTMLElement) => void, first?: HTMLElement): void {
  const keep = new Set(want);
  for (const [d, c] of cells) {
    if (keep.has(d)) continue;
    drop?.(c);
    c.remove();
    cells.delete(d);
  }
  let prev: HTMLElement | null = first ?? null;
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

const INDEX = /^(?:0|[1-9]\d*)$/;

/** An array of `length()` rows that reads each through `at`, undefined being a hole. */
export const lazyRows = (length: () => number, at: (i: number) => Row | undefined): readonly Row[] =>
  new Proxy<Row[]>([], {
    get: (t, k, r) => (k === 'length' ? length() : typeof k === 'string' && INDEX.test(k) ? at(Number(k)) : Reflect.get(t, k, r)),
    has: (t, k) => (typeof k === 'string' && INDEX.test(k) ? at(Number(k)) !== undefined : Reflect.has(t, k)),
  });

/** Why a pivot shows a message in place of its table. */
export type PivotRefused = 'partial-data' | 'too-large' | 'loading' | 'failed';

/** A cell write with the record it was read from and the text it came as. */
export type Pasted<R> = { readonly id: Id; readonly def: Column<R>; readonly value: Scalar; readonly record: R; readonly text?: string };

/** The parts of a grid that a bundle holds only through the entry that passes them. A part left out does nothing. */
interface Parts {
  readonly details?: typeof rowDetails;
  readonly moves?: typeof rowMoves;
  readonly sticky?: typeof stickyGroups;
  readonly totals?: typeof groupTotals;
  readonly tall?: typeof pageScroll;
  readonly fold?: typeof foldColumns;
  readonly pages?: typeof gridPages;
  readonly rowEdit?: typeof rowEditing;
  readonly clipboard?: typeof gridClipboard;
  readonly summary?: typeof selectionSummary;
  readonly numbers?: typeof rowNumbers;
  readonly flash?: typeof flashing;
  readonly spans?: typeof cellSpans;
  readonly pageOf?: typeof pageOf;
  readonly ranges?: typeof cellRanges;
  readonly search?: typeof gridSearch;
  readonly server?: typeof serverRows;
}

/** What a grid's parts read and call of it. The values that change are read through it each time. */
export interface Core<R> {
  readonly actOn: () => Rect | null;
  readonly adopt: (next: GridSelection | GridQuerySelection) => void;
  readonly announce: (message: string) => void;
  readonly apply: (gesture: GridSelection | GridQuerySelection) => void;
  readonly ariaRow: (i: number) => number;
  readonly arrow: (key: string) => string;
  readonly backToCell: () => void;
  readonly body: HTMLDivElement;
  readonly bodyTop: (i: number) => number;
  readonly branched: () => boolean;
  readonly bring: (w: number) => number;
  readonly cellAtPoint: (x: number, y: number) => CellFocus;
  readonly cellSel: boolean;
  readonly begin: (next: Session, cell: { readonly row: Id; readonly col: string }) => void;
  readonly cancelEdit: () => void;
  readonly checkEdit: () => void;
  readonly checkValue: (def: Column<R>, value: Scalar | Error, record: R) => string | null | PromiseLike<string | null>;
  readonly colAxis: ScrollAxis;
  readonly columnsFor: (extra: readonly number[]) => number[];
  readonly commitEdit: (then: After, steal?: boolean) => void;
  readonly connection: Connection<R> | undefined;
  readonly container: HTMLElement;
  /** What a copy takes now. Null, and the reason announced, when there is nothing or the ranges do not line up. */
  readonly copied: (headers?: boolean) => Copied<R> | null;
  /** Answers a copy or cut event of the grid's. Null when it is not the grid's or copied nothing. */
  readonly copyEvent: (e: ClipboardEvent) => Copied<R> | null;
  readonly dataCols: (from: number, to?: number) => Column<R>[];
  readonly dated: () => ColumnState;
  readonly defOf: (id: string) => Column<R> | undefined;
  readonly doc: Document;
  readonly drawGroup: (slot: Slot, row: Extract<Row, { kind: 'group' }>, active: boolean) => void;
  readonly drawHeaders: () => void;
  readonly drawRecord: (slot: Slot, row: Extract<Row, { kind: 'record' }>, i: number, active: boolean, onlyNew?: boolean) => void;
  /** Writes a record's value in a column into `target`, as a cell shows it. `c` is the element its content is kept by. */
  readonly drawValue: (c: HTMLElement, target: HTMLElement, col: Column<R>, id: Id, record: R) => void;
  /** Opens the editor of a column left out in `box`; `done` runs when it closes, with whether it had the focus. */
  readonly editIn: (id: Id, def: Column<R>, box: HTMLElement, done: (focus: boolean) => void) => void;
  readonly edgeScroll: (x: number, y: number) => void;
  /** The record whose editors are open. */
  readonly editingId: () => Id | undefined;
  /** The user typed in an open editor. */
  readonly editInput: () => void;
  readonly errorAt: (i: number) => unknown;
  readonly failed: (error: unknown) => string;
  readonly fill: (from: Rect, to: { readonly down: boolean; readonly at: number }, done?: () => void) => void;
  readonly focusRect: () => (Rect & { readonly solid: boolean }) | null;
  readonly focusEditor: (control: CellEditor) => void;
  readonly focused: () => Element | null;
  readonly focusedIn: () => Element | null;
  readonly grid: HTMLDivElement;
  /** The column header row, and the band rows over it with their cells by the index of their band in `placed`. */
  readonly head: HTMLElement;
  readonly bandRows: readonly HTMLElement[];
  readonly bandCells: readonly ReadonlyMap<number, HTMLElement>[];
  readonly placed: readonly (readonly PivotBand[])[];
  /** How many rows stand over the body. */
  readonly top: number;
  readonly groupText: { msgs: Required<GridMessages>; text: GridOptions<R>; weekStart: number | undefined };
  readonly headHeight: () => number;
  readonly heldStill: () => string | null;
  readonly isData: (d: number) => boolean;
  readonly isPinned: (i: number) => boolean;
  readonly isTree: () => boolean;
  readonly loadComputed: ((request: ComputeRequest) => Promise<ComputeResult | null>) | undefined;
  readonly menuItem: (label: string, run: () => void, name?: DrawnIcon) => HTMLElement;
  readonly message: (error: unknown) => string;
  readonly makeCell: (d: number, role: string) => HTMLElement;
  readonly makeEditor: (def: Column<R>, record: R, value: Scalar, typed: string | null, changed: () => void) => Editor;
  readonly makeFootCell: (d: number) => HTMLElement;
  readonly mounted: Map<number, Slot>;
  readonly msgs: Required<GridMessages>;
  readonly nameOf: (record: R) => string;
  /** Shows what an editor has to say: its error, or that it is checked. */
  readonly noteEditor: (own: Editor, header: string, kind: string, note: string) => void;
  readonly open: ((query: ServerQuery, branch?: RowBranch) => RowWindow) | undefined;
  readonly openDetail: (id: Id) => void;
  readonly opens: (def: Column<R> | undefined, id: Id) => def is Column<R>;
  readonly options: GridOptions<R>;
  readonly ordered: () => RowSource<R>;
  readonly parentOf: (id: Id) => Id | null;
  readonly pinTop: HTMLElement;
  readonly pinnedBottom: () => number;
  readonly pinnedTop: () => number;
  readonly pivot: GridPivot | undefined;
  readonly pop: Popup;
  readonly pos: Positions;
  /** The editor's draft as the cell's value, or why it cannot be one. */
  readonly readDraft: (control: CellEditor, def: Column<R>, record: R) => Scalar | Error;
  readonly redrawDetails: () => void;
  readonly refresh: () => void;
  readonly release: (c: HTMLElement) => void;
  readonly relayoutRows: () => void;
  readonly render: () => void;
  readonly restoreFocus: (had: Element | null) => void;
  readonly reveal: (f: CellFocus) => void;
  readonly rowAt: (y: number) => number;
  readonly rowAxis: ScrollAxis;
  readonly rowCount: () => string;
  readonly rowPos: () => number;
  readonly rowSize: (i: number) => number;
  readonly rowTop: (i: number) => number;
  readonly rowsKeyOf: (q: ServerQuery) => string;
  readonly rtl: boolean;
  readonly scrollToY: (y: number) => void;
  readonly searchWords: () => readonly string[] | null;
  readonly setFocus: (next: CellFocus, move: boolean, take?: boolean) => void;
  readonly setToggle: (t: HTMLElement, open: boolean | null) => void;
  readonly show: (next: GridSelection | GridQuerySelection, preview?: boolean) => void;
  readonly source: GridSource<R>;
  readonly span: (from: CellFocus, to: CellFocus) => CellRange | null;
  readonly staleShown: () => boolean;
  readonly stuckOver: (i: number) => number;
  readonly support: QuerySupport | undefined;
  /** The calculated columns in force, with `calculatedColumns`. */
  readonly calc: Calculation<R> | undefined;
  /** Applies a user's change of the column state. */
  readonly commit: (next: ColumnState) => void;
  readonly focusHead: (id: string) => void;
  readonly sx: 1 | -1;
  readonly sync: () => void;
  readonly toPage: (w: number, n?: number) => number;
  readonly toWhole: (i: number) => number;
  readonly toggle: (row: number) => void;
  readonly toggled: WeakMap<HTMLElement, { readonly toggle: HTMLElement; readonly label: HTMLElement }>;
  readonly track: (e: PointerEvent, on: { move?: (ev: PointerEvent) => void; up?: () => void; cancel?: () => void; tick?: () => void}) => void;
  readonly valueOf: (def: Column<R>, t: string, record: R, pasted?: boolean) => Scalar | Error;
  readonly view: GridView | undefined;
  readonly wideCell: (slot: Slot) => HTMLElement;
  readonly withToggle: (c: HTMLElement) => HTMLElement;
  readonly writable: (id: Id) => boolean;
  readonly writeChecked: (cells: readonly Pasted<R>[], refused: CellError[], done: (written: number | null, refused: readonly CellError[]) => void) => void;
  readonly zone: string;
  readonly defs: readonly Column<R>[];
  readonly derived: DerivedRows;
  readonly derivedQuery: RowQuery<R>;
  readonly destroyed: boolean;
  readonly endGesture: (() => void) | null;
  focus: CellFocus;
  focusRow: Row | undefined;
  /** The height of the body in the page, in px. */
  readonly extent: number;
  readonly foot: number;
  /** Each open group has a row of its totals after it. */
  readonly footers: boolean;
  readonly groupBy: readonly GroupLevel<R>[] | undefined;
  goal: CellFocus | null;
  readonly laid: string;
  readonly lay: Layout<R>;
  lines: Map<Id, PivotLine>;
  readonly local: DerivedRows;
  readonly pb: number;
  readonly plan: PivotPlan<R> | null;
  readonly pt: number;
  pview: PivotView | null;
  query: RowQuery<R>;
  range: { readonly key: string; readonly rowsKey: string; readonly query: ServerQuery; readonly win: Branches['win']; readonly branches: Branches | null; readonly view: Pick<DerivedRows, 'rows' | 'indexOf'>; readonly stop: () => void; } | null;
  refused: PivotRefused | null;
  readonly rh: number;
  readonly rowClass: ((row: Row, record: R | undefined) => string | undefined) | undefined;
  readonly sel: GridSelection;
  readonly selRows: ReadonlySet<Id>;
  readonly session: Session | null;
  skipped: number;
  stamp: number;
  state: ColumnState;
  wanted: ColumnState | undefined;
  readonly spans: ReturnType<typeof cellSpans<R>> | undefined;
  readonly whole: DerivedRows;
}

/**
 * The key of an option for the Gantt alone, not public API: a cap to slide the rows with, instead of one of the grid's
 * own. The timeline pane beside the grid draws the same rows, and both panes place them by the one `offset`, so they
 * agree at every scroll position. The grid alone resizes, reads and moves it; the other pane reads `offset` and
 * `position` and writes `element` to its own scroller. Its `maxExtent` must be `MAX_EXTENT_PX`, the length every
 * browser lays out, which `createScrollCap()` gives.
 */
const ROW_CAP = Symbol.for('flowact.grid.rowCap');

/** The key of another option for the Gantt alone, not public API: its own rows that stay at the top, in place of `stickyGroups`. */
const STICKY = Symbol.for('flowact.grid.sticky');

/** The key of a third one: how many rows the Gantt adds after the grid's own (`aria-owns`), for `aria-rowcount`. */
const ROWS_AFTER = Symbol.for('flowact.grid.rowsAfter');

/** Rows kept at the top of the others. `drawStuck(true)` after the column window alone moved. */
interface StickyRows {
  readonly stuckOver: (i: number) => number;
  readonly stuckNow: () => readonly { readonly row: number; readonly push: number }[];
  readonly drawStuck: (cols?: boolean) => void;
  readonly stuck: () => readonly { readonly row: number; readonly push: number }[];
}

export function createGrid<R>(container: HTMLElement, options: GridOptions<R>): Grid<R> {
  return buildGrid(container, options, { details: rowDetails, rowEdit: rowEditing, clipboard: gridClipboard, summary: selectionSummary, numbers: rowNumbers, flash: flashing, spans: cellSpans, moves: rowMoves, sticky: stickyGroups, totals: groupTotals, tall: pageScroll, fold: foldColumns, pages: gridPages, pageOf, ranges: cellRanges, search: gridSearch, server: serverRows });
}

/** The options of `createPlainGrid`: those of `createGrid` but for the parts it has no code for. */
export type PlainGridOptions<R> = Omit<GridOptions<R>, 'rowEditing' | 'rowNumbers' | 'flashChanges' | 'clipboard' | 'selectionSummary' | 'onSelectionSummaryChange' | 'rowDetail' | 'openDetails' | 'onOpenDetailsChange' | 'rowOrder' | 'stickyGroups' | 'groupTotals' | 'autoHeight' | 'page' | 'onPageChange' | 'cellSelection' | 'search' | 'connection' | 'selectAll' | 'loadComputed' | 'support' | 'pivot' | 'pivotResize' | 'pivotEngine' | 'view'>;
export type PlainGrid<R> = Omit<Grid<R>, 'editRow' | 'copy' | 'getSelectionSummary' | 'setSearch' | 'findNext' | 'getFound' | 'setPage' | 'getPage' | 'setOpenDetails' | 'getOpenDetails' | 'getPivotRefusal' | 'getPivotSeries' | 'getPivotFilter'>;

/**
 * A grid without the parts that few grids turn on, for a view that stands on one, such as the task list of a Gantt, or
 * an app that counts its bytes.
 */
export function createPlainGrid<R>(container: HTMLElement, options: PlainGridOptions<R>): PlainGrid<R> {
  return buildGrid(container, options, {});
}

function buildGrid<R>(container: HTMLElement, options: GridOptions<R>, parts: Parts): Grid<R> {
  const { connection, loadComputed, view } = options;
  const pivot = view ? pivotOf(view, options) : options.pivot;
  // Read here, so a size it refuses throws before anything is drawn.
  const page = pivot ? null : (parts.pageOf?.(view?.page ?? options.page ?? null) ?? null);
  /** Defined in range mode only: opens the server window of a query. A pivot opens none. */
  const open = pivot ? undefined : connection?.rows?.bind(connection);
  const engine = options.pivotEngine as unknown as typeof pivotPlan | undefined;
  if ('timeMessages' in options) throw new TypeError('timeMessages is now timeEditorMessages');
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
            pivoting?.changed();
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

  // The parts, made at the end, once everything they read is there.
  /** Header bands that collapse and move. */
  const folds = pivot ? undefined : (options.bands as unknown as BandEngine | undefined);
  let banding: (Omit<ReturnType<BandEngine['part']>, 'step' | 'beside'> & Partial<Pick<ReturnType<BandEngine['part']>, 'step' | 'beside'>>) | undefined;
  let details: ReturnType<typeof rowDetails<R>> | undefined;
  let moves: ReturnType<typeof rowMoves<R>> | undefined;
  let rows: ReturnType<typeof rowEditing<R>> | undefined;
  let numbers: ReturnType<typeof rowNumbers<R>> | undefined;
  let flash: ReturnType<typeof flashing<R>> | undefined;
  let notes: NotesPart<R> | undefined;
  /** While the grid's own write runs: the source tells of it in the same call. */
  let writing = false;
  let spans: ReturnType<typeof cellSpans<R>> | undefined;
  let stats: ReturnType<typeof selectionSummary<R>> | undefined;
  let clip: ReturnType<typeof gridClipboard<R>> | undefined;
  let sticky: StickyRows | undefined;
  let totals: ReturnType<typeof groupTotals<R>> | undefined;
  let tall: ReturnType<typeof pageScroll<R>> | undefined;
  let pages: ReturnType<typeof gridPages<R>> | undefined;
  let ranges: ReturnType<typeof cellRanges<R>> | undefined;
  let finding: ReturnType<typeof gridSearch<R>> | undefined;
  let server: ReturnType<typeof serverRows<R>> | undefined;
  let pivoting: ReturnType<typeof pivotRows<R>> | undefined;

  const msgs: Required<GridMessages> = { ...DEFAULT_MESSAGES, ...options.messages };
  const calculate = options.calculatedColumns as unknown as Calculate | undefined;
  const formats = (options.formatRules as unknown as FormatEngine | undefined)?.<R>();
  let given = options.columns;
  let calc: Calculation<R> | undefined;
  /** The server's support, with the calculated columns it can compute. */
  let { support } = options;
  const cellSel = !pivot && options.cellSelection === true;
  const controlled = options.selection !== undefined;
  const rowSel = !pivot && (options.checkboxSelection === true || (options.rowSelection ?? (!cellSel && (controlled || options.onSelectionChange !== undefined))));
  /** Select all means the query itself: the app asked for it and the server pages the rows. */
  const allQuery = rowSel && open !== undefined && options.selectAll === 'query';
  const selectDef: Column<R> = { id: SELECT_COLUMN, header: msgs.selectColumn, value: () => null, width: 40, minWidth: 40, pin: 'start', align: 'center', sortable: false, filterable: false, searchable: false };
  // In range mode the order of the rows is the server's.
  const rowOrder = pivot || open ? undefined : options.rowOrder;
  const rowDetail = pivot ? undefined : options.rowDetail;
  const toolsOf = (cols: readonly ColumnDef<R>[]): readonly Column<R>[] => [
    // ponytail: wide enough for 99,999; a longer number needs the app to widen the column in the column state.
    ...(parts.numbers && options.rowNumbers && !pivot ? [{ ...selectDef, id: NUMBER_COLUMN, header: msgs.numberColumn, width: 56, align: 'end' as const, type: 'number' as const }] : []),
    ...(rowOrder ? [{ ...selectDef, id: MOVE_COLUMN, header: msgs.moveColumn, width: 32, minWidth: 32 }] : []),
    ...(options.checkboxSelection && !pivot ? [selectDef] : []),
    ...(rowDetail || (parts.fold && !pivot && cols.some((c) => c.priority !== undefined)) ? [{ ...selectDef, id: DETAIL_COLUMN, header: msgs.detailColumn, width: 32, minWidth: 32 }] : []),
  ];
  const zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { dateGrid, locale, hourCycle, calendarSystem, weekStart } = options;
  if (weekStart !== undefined && (!Number.isInteger(weekStart) || weekStart < 0 || weekStart > 6)) throw new RangeError(`weekStart must be 0..6: ${weekStart}`);
  const dates = dateGrid && { dateGrid, zone, calendar: options.calendar, messages: { ...TIME_MESSAGES, ...options.timeEditorMessages }, locale, calendarSystem, weekStart };
  const loc = options.locale !== undefined || options.hourCycle !== undefined || options.calendarSystem !== undefined ? localText(options) : undefined;
  /** What a paste reads besides the plain forms: the number and day text of the grid's locale, the runtime's without one. */
  const read = localRead(options);
  /** Range mode: the filter kinds and text operators the server applies to the key. */
  const served = (id: string): readonly FilterSupport[] => (support && Object.hasOwn(support.filter, id) ? support.filter[id] : undefined) ?? [];
  const servedFilter = (id: string, f: ColumnFilter): boolean => served(id).includes(f.kind === 'text' ? f.op : f.kind === 'relative' ? 'date' : f.kind);
  /** What a filter that moves with the day counts from: the zone's day, and the weeks and months groups use. */
  const today = { zone, ...datesOf({ text: options, weekStart }) };
  const servedGroup = (id: string, unit: BucketUnit | undefined): boolean => {
    const keys = support?.group?.keys;
    return keys !== undefined && Object.hasOwn(keys, id) && keys[id]!.includes(unit ?? 'value');
  };
  /** Range mode: a column the server cannot sort or filter by does neither, and keeps why in `unserved`. */
  const serve = (c: Column<R>): Column<R> => {
    if (!open) return c;
    const type = c.type ?? 'text';
    const sort = c.sortable !== false && (c.compare !== undefined || !support?.sort.includes(c.id));
    const filter = c.filterable !== false && !served(c.id).some((k) => (type === 'text' ? (TEXT_OPS as readonly string[]).includes(k) : k === type));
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
  const withSelect = (given: readonly ColumnDef<R>[]): readonly Column<R>[] => {
    // A plain grid draws no wide cell, so none of its outputs may find one in the layout either.
    const cols = parts.spans ? given : given.map(({ colSpan: _c, ...c }): ColumnDef<R> => c);
    const resolved = fitWidths(cols.map((c) => serve(resolveColumn(c, zone, msgs, loc, options.timeEditorMessages?.units))), cols);
    const tools = toolsOf(cols);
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
    formats?.take(next?.formatRules);
    return { ...keep(settled(next)), ...folds?.settle(defs, next?.collapsedBands) };
  };
  const keep = (s: ColumnState): ColumnState => (calc?.columns.length || formats ? { ...s, ...(calc?.columns.length && { calculated: calc.columns }), ...formats?.saved() } : s);
  /** The columns' settings as laid out: those a collapsed band hides count as hidden. */
  const settingsNow = (): readonly ColumnSetting[] => folds?.shown(defs, state) ?? state.columns;
  const settled = (next?: ColumnState): ColumnState => {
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
    const { where: asked } = datedState(s, today);
    const declined = asked !== undefined && refuseWhere(asked, support) !== null;
    whereRefused = declined || whereRefusal(defs, next) === 'refused';
    if (!declined) return { ...kept, sort, filters };
    const { where, ...rest } = kept;
    return { ...rest, sort, filters };
  };

  let defs: readonly Column<R>[] = [];
  const planOf = (columns: readonly ColumnDef<R>[], calculation = calc) => (pivot && engine ? engine(pivot, columns, { zone, msgs, text: options, loc, units: options.timeEditorMessages?.units, header: measurer()?.header, calculation }) : null);
  let plan = null as PivotPlan<R> | null;
  /** Takes the app's columns and, after them, those `next` calculates. A pivot that does not fit them throws before anything changes. */
  const define = (columns: readonly ColumnDef<R>[], next: ColumnState | undefined): void => {
    const made = calculate?.(columns, next?.calculated, { zone, msgs, loc, units: options.timeEditorMessages?.units, container });
    const all = made?.defs ?? columns;
    plan = planOf(all, made);
    given = columns;
    calc = made;
    support = made ? made.support(options.support) : options.support;
    defs = withSelect(all);
  };
  /** The same for another state over the same columns. */
  const recalculate = (next: ColumnState): void => {
    if (calc && JSON.stringify(next.calculated ?? []) !== JSON.stringify(calc.columns)) define(given, next);
  };
  define(options.columns, view ? view.state : options.columnState);
  /** The pivot as last laid out, and the key of the columns `lay` holds. */
  let pview: PivotView | null = null;
  let laid = '';
  /** The column state given since the pivot's last view, settled on the next view. */
  let wanted: ColumnState | undefined;
  /** The pivot's bands over its columns as `lay` shows them. */
  let placed: readonly (readonly PivotBand[])[] = [];
  let refused: PivotRefused | null = null;
  let state = normalize(view ? view.state : options.columnState);
  let query: RowQuery<R> = { ...options.query, ...(view && foldsOf(view)) };
  const groupText = { msgs, text: options, weekStart };
  /** The column state as rows, a server and a pivot read it: each moving range as its dates of today. */
  const dated = (): ColumnState => datedState(state, today);
  /** The group levels in force: the column state's, else the query's, which a server cannot be sent. */
  const levelsNow = (): RowQuery<R>['groupBy'] => (state.group?.length ? groupLevels(defs, state.group, groupText) : open ? undefined : query.groupBy);
  let groupBy = levelsNow();
  /** Range mode: the server groups or nests the rows. */
  const branched = (): boolean => (state.group?.length ?? 0) > 0 || (query.parent !== undefined && support?.tree === true);
  let rowClass = options.rowClass;
  /** Record row heights, or undefined while every row is `rh` tall. A pivot's lines are always `rh`. */
  const sizable = !pivot || options.pivotResize === true;
  let heights = pivot ? undefined : options.rowHeights;
  const treeId = (): string | undefined => options.treeColumn ?? defs.find((c) => !TOOLS.has(c.id))?.id;
  /** The columns left out now. An open editor keeps them as they are, so neither it nor its cell moves. */
  let gone = NONE;
  const foldNow = (): ReadonlySet<string> => (pivot || (viewWidth > 0 && session) ? gone : (parts.fold?.(defs, settingsNow(), viewWidth, treeId(), rowDetail ? null : DETAIL_COLUMN) ?? NONE));
  /** Lays the columns out again when others fit now. True when it did. */
  const refold = (): boolean => {
    const next = viewWidth > 0 ? foldNow() : gone;
    if (next.size === gone.size && [...next].every((id) => gone.has(id))) return false;
    relayout();
    return true;
  };
  /** A pivot lays out its view's columns as defined; other grids lay out `defs` under the column state. */
  const layoutNow = (): Layout<R> => {
    if (!pivot) return layoutOf(defs, settingsNow(), treeId(), viewWidth, (gone = foldNow()));
    return layoutOf((pview?.columns ?? []) as unknown as readonly Column<R>[], pview?.shown(state) ?? [], PIVOT_ROWS);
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
  /** What a row of the page adds to its index to give its index in `whole`. */
  let skipped = 0;
  /** Range mode: the server window of the current sort and filters, its rows, and the query it was opened with. */
  let range: { readonly key: string; readonly rowsKey: string; readonly query: ServerQuery; readonly win: Branches['win']; readonly branches: Branches | null; readonly view: Pick<DerivedRows, 'rows' | 'indexOf'>; readonly stop: () => void } | null = null;
  let focus: CellFocus = { row: 0, col: 0 };
  let focusRow: Row | undefined;
  let focusId: string | undefined;
  /** False until the first render, so building the grid fires no focus event. */
  let live = false;
  /** Keyboard resize mode on a header: the column and the width Escape restores. */
  let resizing: { readonly id: string; readonly from: number } | null = null;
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
  grid.append(...bandRows, head, ...(filterRow ? [filterRow] : []), body, footRow);
  const liveRegion = doc.createElement('div');
  liveRegion.className = 'fs-grid-live';
  liveRegion.setAttribute('role', 'status');
  dropFirstView(container);
  container.append(grid, liveRegion);
  const pop = createPopup(container, rtl);

  const rowAxis = createScrollAxis(fixedAxis(0, rh), ROW_OVERSCAN_PX);
  /** The content height of each measured row, by record id. Kept across derivations; dropped when the cells are laid out anew. */
  const measured = new Map<Id, number>();
  /** The height of the open detail under row `i`, 0 when none is open. */
  const detailSize = (i: number): number => details?.detailSize(i) ?? 0;
  /** The detail of this grid's own an element is in. */
  const detailOf = (t: EventTarget | null): Element | null => details?.detailOf(t) ?? null;
  /** The height the group headers kept over row `i` take. */
  const stuckOver = (i: number): number => sticky?.stuckOver(i) ?? 0;
  /**
   * The body row axis over `derived.rows`. Every body y goes through the four below, never through `index * rh`, so
   * row heights change only how the axis is built. The header, filter and summary rows keep `rh`.
   */
  const buildRowAxis = (n: number): Axis => {
    const openAt = details?.layOut() ?? [];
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
  /** `aria-rowindex` of display row `i`: each open detail above it is a row of the grid too. */
  const ariaRow = (i: number): number => toWhole(i) + 1 + top + (details?.above(i) ?? 0);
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
  const rowCap = (options as { readonly [ROW_CAP]?: ScrollCap })[ROW_CAP] ?? createScrollCap();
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
    if (tall) {
      // The body's height sets the grid's, which the cap has to hear of.
      tall.size();
      rowCap.resize(axisExtent(rowAxis.axis), capViewport());
    }
    // `placedAt` is still set when the rows just came back under the cap, where the bar has to move to them.
    if ((capped() || placedAt !== 0) && shown() && grid.scrollTop !== rowCap.element) scrollToY(rowCap.position);
    repositionRows();
  };
  /** Puts the mounted rows where the window sits, after it slid under them. */
  const repositionRows = (): void => {
    if (rowCap.offset === placedAt) return;
    placedAt = rowCap.offset;
    for (const [i, s] of mounted) s.el.style.top = `${bodyTop(i)}px`;
    details?.placeDetails();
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
    tall?.lead();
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

  const drawValue = (c: HTMLElement, target: HTMLElement, col: Column<R>, id: Id, record: R): void => {
    const v = col.value(record);
    if (col.mount) bind(c, target, col.mount, id, record, v);
    else if (col.render) col.render(target, v, record);
    else setText(target.classList.contains('fs-grid-cell') ? textOf(target) : target, col.screen ? col.screen(v) : col.format ? col.format(v, record) : text(v));
  };

  const isTree = (): boolean => (pivot ? pivot.rows.length > 1 : open ? branched() : query.parent !== undefined || (groupBy?.length ?? 0) > 0);
  const isCenter = (d: number): boolean => d >= lay.left && d < lay.right;
  const sideOf = (d: number): number => (d < lay.left ? 0 : d < lay.right ? 1 : 2);
  const editorName = (def: ColumnDef<R>): string => def.editor ?? DEFAULT_EDITOR[def.type ?? 'text'];
  const selectable = (id: Id): boolean => source.selectable?.(id) !== false;
  const writable = (id: Id): boolean => source.editable?.(id) !== false;
  const editable = (def: Column<R> | undefined): def is Column<R> => def !== undefined && def.set !== undefined && source.transact !== undefined && !TOOLS.has(def.id);
  /** Whether this one cell takes an edit: its column, its record and the column's own word on the record. */
  const opens = (def: Column<R> | undefined, id: Id): def is Column<R> => editable(def) && !spans?.covered(id, def.id) && writable(id) && (!def.editable || def.editable(source.get(id) as R));
  const editingId = (): Id | undefined => (edit.kind === 'idle' ? undefined : edit.cell.row);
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
      c.dataset.pin = 'start';
      c.style.insetInlineStart = `${lay.stick[d]}px`;
    } else if (d >= lay.right) {
      c.dataset.pin = 'end';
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
    c.dataset.pin = 'start';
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
    if (sizable) {
      const grip = doc.createElement('div');
      grip.className = 'fs-grid-resizer';
      grip.setAttribute('aria-hidden', 'true');
      c.append(grip);
    }
    const { unserved, about } = lay.cols[d]!;
    if (unserved?.sort || about) c.title = [unserved?.sort && msgs.cannotSort(def.header), about].filter(Boolean).join('. ');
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

  /** The number and date columns whose filter cell shows its operators, by the column menu. */
  const choosing = new Set<string>();
  const makeFilterCell = (d: number): HTMLElement => {
    const c = makeCell(d, 'gridcell');
    c.classList.add('fs-grid-fcell');
    const def = lay.cols[d] as Column<R>;
    if (pivot && def.id === PIVOT_ROWS) {
      // The row header holds the date filter of each row date level's column.
      for (const id of new Set(pivot.rows.flatMap((l) => (typeof l !== 'string' && ('unit' in l || 'ranges' in l) ? [l.column] : [])))) {
        const col = defOf(id);
        if (col && col.filterable !== false) c.append(...filterEditors(container, col, filterOf(state, id), (f) => commit(setFilter(state, id, f)), () => {}, msgs, read, ['date'], options.icons, dates));
      }
    } else if (def.filterable !== false) {
      const change = (f: Parameters<typeof setFilter>[2]): void => commit(setFilter(state, def.id, f));
      c.append(...filterEditors(container, def, filterOf(state, def.id), change, (b) => openSetFilter(def, b), msgs, read, open && served(def.id), options.icons, dates, choosing.has(def.id)));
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
  const makeBand = (b: PivotBand, k: number): HTMLElement => {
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
        c.dataset.pin = 'start';
        c.style.insetInlineStart = `${lay.stick[b.from]}px`;
      } else {
        c.dataset.pin = 'end';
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
    banding?.draw(c, k, b.from);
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
      // The band with the focus stays while the columns scroll away under it, as a cell does.
      const held = k === focus.row + top ? (banding?.find() ?? -1) : -1;
      if (held >= 0 && !shown.includes(held)) shown.splice(shown.filter((b) => b < held).length, 0, held);
      syncCells(bandRows[k] as HTMLElement, bandCells[k] as Map<number, HTMLElement>, shown, (b) => makeBand(row[b] as PivotBand, k));
    });
    banding?.mark();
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
    if (!slot.group?.classList.contains('fs-grid-group')) {
      for (const c of slot.cells.values()) release(c);
      slot.el.replaceChildren();
      slot.cells.clear();
      slot.group = makeGroupCell();
      slot.el.append(slot.group);
    }
    return slot.group;
  };

  const drawGroup = (slot: Slot, row: Extract<Row, { kind: 'group' }>, active: boolean): void => {
    if (totals) return totals.draw(slot, row, active);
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
      el.replaceChildren();
      slot.cells.clear();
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
    const marks = finding?.marks(record, i);
    const fill = cellSel ? actOn() : null;
    /** A record the source keeps out of editing: every cell of it is read-only, whatever its column allows. */
    const locked = !writable(row.id);
    const many = slot.copy || editingId() !== row.id ? undefined : session?.many;
    const editCol = session && !session.many && !slot.copy && edit.kind !== 'idle' && edit.cell.row === row.id ? (lay.index.get(edit.cell.col) ?? -1) : -1;
    const added = onlyNew ? new Set<HTMLElement>() : null;
    const make = (d: number): HTMLElement => {
      const c = makeBodyCell(d);
      added?.add(c);
      return c;
    };
    const want = columnsFor([...(active ? [focus.col] : []), editCol, ...(many?.cols() ?? [])]);
    syncCells(el, slot.cells, spans ? spans.want(want, record) : want, make, release);
    for (const [d, c] of slot.cells) {
      if (added && !added.has(c)) continue;
      c.tabIndex = active && d === focus.col ? 0 : -1;
      spans?.draw(c, d, record);
      const col = lay.cols[d] as Column<R>;
      flash?.draw(c, row.id, col.id, record);
      // A cell no editor opens on says so, as long as a cell beside it does take one: in a grid where nothing is
      // edited the state is the whole table's and saying it cell by cell tells a reader nothing. Written before the
      // branches that go on to the next cell, so no recycled cell keeps the mark of the cell it was.
      if (someEditable() && !TOOLS.has(col.id) && !opens(col, row.id)) c.setAttribute('aria-readonly', 'true');
      else c.removeAttribute('aria-readonly');
      if (col.id === SELECT_COLUMN) {
        drawCheck(c, msgs.selectRow, picked(row.id));
        continue;
      }
      if (col.id === NUMBER_COLUMN) {
        numbers?.draw(c, i);
        continue;
      }
      if (col.id === DETAIL_COLUMN) {
        details?.drawOpen(c, row.id, record, isPinned(i));
        continue;
      }
      if (col.id === MOVE_COLUMN) {
        moves?.drawGrip(c, record, locked, isPinned(i));
        continue;
      }
      if (many?.place(c, row.id, col.id)) continue;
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
      const at = (k: number): boolean => (spans ? spans.head(i, k) : k) === d;
      const mark = marks?.hit.some(at) ? (at(marks.now) ? 'current' : '') : null;
      if (mark === null) c.removeAttribute('data-found');
      else if (c.getAttribute('data-found') !== mark) c.setAttribute('data-found', mark);
      // Only a column with the hook writes the class, so one without it never carries a stale one.
      if (col.cellClass) {
        const cls = col.cellClass(col.value(record), record);
        const base = d === lay.tree ? 'fs-grid-cell fs-grid-tree' : 'fs-grid-cell';
        c.className = cls ? `${base} ${cls}` : base;
      }
      drawValue(c, target, col, row.id, record);
      notes?.draw(c, row.id, col.id, record);
      formats?.draw(c, col, row.id, record);
      if (!cellSel) continue;
      ranges?.draw(c, i, d, fill);
    }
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
    if (!row) return server?.drawPending(slot, i, i === focus.row);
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

  /** Whether the cell of row `i` is one with the cell over it: the same value in the next row, with nothing drawn between. */
  const joins = (i: number, d: number): boolean => {
    const [a, b] = [derived.rows[i - 1], derived.rows[i]];
    if (a?.kind !== 'record' || b?.kind !== 'record' || (spans && !spans.alike(i - 1, i, d)) || isPinned(i) || isPinned(i - 1) || detailSize(i - 1) > 0) return false;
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
    const y = rowPos() + pinnedTop() + (sticky?.stuck().length ?? 0) * rh;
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
    const fresh = details?.drawDetails(rows);
    const order: Element[] = [pinTop];
    if (win) for (const i of rows) if (i < win.start || i >= win.end) order.push((mounted.get(i) as Slot).el);
    for (const i of rows) if (!win || (i >= win.start && i < win.end)) order.push((mounted.get(i) as Slot).el);
    if (details?.openAt().length) placeInOrder([pinTop, ...details.withDetails(rows), pinBottom], (el) => el.className === 'fs-grid-detail' && !fresh?.has(el));
    else placeInOrder([...order, pinBottom]);
    for (const at of [want.slice(0, pt), want.slice(want.length - pb)]) placeInOrder(at.map((i) => (mounted.get(i) as Slot).el));
    sticky?.drawStuck();
    drawMerged();
  };

  /** Reads scroll position and viewport size into the axes and re-renders when either window moved. */
  const sync = (): void => {
    tall?.check();
    // A scroll top the grid did not write is the reader's, and it ends whatever move the grid was making.
    if (grid.scrollTop !== wrote) goal = null;
    const rows0 = rowAxis.range();
    const cols0 = colAxis.range();
    const width = grid.clientWidth;
    if (width !== viewWidth) {
      grid.style.setProperty('--fs-grid-vw', `${(viewWidth = width)}px`);
      // The layout reads the width again and comes back here.
      if (width > 0 && !pivot && lay.cols.some((c) => c.flex)) return relayout();
      if (refold()) return;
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
      sticky?.drawStuck();
      drawMerged();
    }
    if (colAxis.range() === cols0) return;
    drawHeaders();
    for (const [i, s] of mounted) {
      const row = derived.rows[i];
      if (row?.kind === 'record') drawRecord(s, row, i, i === focus.row, true);
      else if (row && totals) drawGroup(s, row, i === focus.row);
    }
    sticky?.drawStuck(true);
    drawMerged();
  };

  const cellAt = (f: CellFocus): HTMLElement | undefined => {
    if (f.row === HEAD) return headCells.get(f.col);
    if (f.row < HEAD) return bandCells[f.row + top]?.get(banding?.find(f) ?? -1);
    if (f.row === (over ? -1 : derived.rows.length)) return footCells.get(f.col);
    if (f.row < 0) return filterCells.get(f.col);
    const s = mounted.get(f.row);
    return s?.cells.get(f.col) ?? s?.group ?? undefined;
  };

  /** The one place focus changes. Clamps to the grid and fires onFocusChange when the cell, its row, or its column changed. */
  const commitFocus = (next: CellFocus): void => {
    const asked = Math.min(Math.max(next.col, 0), Math.max(0, lay.cols.length - 1));
    const row = banding && next.row < HEAD && banding.find({ row: next.row, col: asked }) >= 0 ? next.row : Math.min(Math.max(next.row, HEAD), derived.rows.length - 1 + foot);
    const col = spans ? spans.take(row, asked) : asked;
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
    // The cell that had it may hold another editor by now, or none, and the edit has handed the focus on.
    if (had && !had.isConnected && inEditor(focused())) return;
    if (!had || (had.isConnected && had !== grid && !had.classList.contains('fs-grid-cell'))) return;
    (cellAt(focus) ?? grid).focus({ preventScroll: true });
  };

  /** Scrolls row `i` into view, drawn by the next `sync`. */
  const revealRow = (i: number): void => {
    if (i < 0 || i >= derived.rows.length || isPinned(i)) return;
    const over = stuckOver(i);
    const y = rowTop(i) - pinnedTop() - over;
    const h = rowSize(i) - detailSize(i) + over;
    const vh = rowAxis.viewport - pinnedTop() - pinnedBottom();
    const at = rowPos();
    // A row taller than the viewport shows its top: there is no scroll position that shows all of it.
    if (y < at || h > vh) scrollToY(y);
    else if (y + h > at + vh) scrollToY(y + h - vh);
  };
  const reveal = (f: CellFocus): void => {
    goal = f;
    revealRow(f.row);
    if (isCenter(f.col) && (totals || derived.rows[f.row]?.kind !== 'group')) {
      const x = itemStart(lay.center, f.col - lay.left);
      const vw = colAxis.viewport;
      const last = (spans ? spans.end(f.row, f.col) : f.col) - lay.left;
      // No further than the cell's start: one over several columns may be wider than the view.
      const end = Math.min(itemStart(lay.center, last) + (lay.widths[last + lay.left] as number), x + Math.max(vw, lay.widths[f.col] as number));
      if (x < scrollX()) scrollToX(x);
      else if (end > scrollX() + vw) scrollToX(end - vw);
    }
    sync();
    tall?.bring(f.row);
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
    tall?.size();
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
  const indexOfRow = (row: Row): number => (row.kind === 'record' ? derived.indexOf(row.id) : range?.branches ? toPage(range.branches.indexOfGroup(row.key, row.footer)) : derived.rows.findIndex((r) => sameRow(r, row)));

  /** The part of a query that decides which records answer it: the sort orders the same ones, so it is left out. */
  const rowsKeyOf = (q: ServerQuery): string => {
    const key = JSON.stringify([q.filters, q.where ?? null, q.search ?? '', q.zone]);
    return q.calculated?.some((c) => key.includes(JSON.stringify(c.id))) ? key + JSON.stringify(q.calculated) : key;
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
  const rowCount = (): string => (range && !range.win.counted ? '-1' : String(whole.rows.length + (details?.openAt().length ?? 0) + top + foot + ((options as { readonly [ROWS_AFTER]?: number })[ROWS_AFTER] ?? 0)));

  /**
   * 1 while a visible column has an aggregate and the summary row shows (in range mode, once the server sent totals), or
   * while a pivot shows its total line there, else 0.
   */
  const footOf = (): number => (pivot ? (!refused && pview?.total ? 1 : 0) : lay.cols.some((c) => c.agg) && (!open || range?.win.totals !== undefined) ? 1 : 0);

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
    const d = totals?.place(withServer(local)) ?? withServer(local);
    whole = d;
    if (!pivot && !open) {
      const p = placeRows(d, pins, (id) => source.get(id) !== undefined);
      pt = p.top;
      pb = p.bottom;
      whole = p.rows;
    }
    skipped = 0;
    return pages?.onPage(whole) ?? whole;
  };
  /** Display index of row `w` of all pages, after turning to its page. */
  const bring = (w: number): number => {
    pages?.turnToRow(w);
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
    const again = pivoting?.again;
    const onAgain = again != null && focused() === again;
    const onFoot = foot === 1 && focus.row === derived.rows.length;
    // A pivot whose columns change lays out again and takes the row now at the focused index, so follow the row focused before.
    const was = focusRow;
    groupBy = levelsNow();
    pages?.first(JSON.stringify([state.sort, state.filters, state.where, state.group, finding?.filters() ? finding.words() : null]));
    if (plan && pivoting) local = pivoting.rows(plan);
    else if (open && server) local = server.rangeRows(open);
    else {
      derivedQuery = { ...queryOf(defs, dated(), query, zone), ...(groupBy && { groupBy }) };
      if (connection?.aggregates) derivedQuery = { ...derivedQuery, aggregates: [] };
      // The search narrows the rows on top of the filters, as a fifth AND; `filter: false` only marks and finds.
      const hit = finding?.keep();
      if (hit) {
        const own = derivedQuery.filter;
        derivedQuery = { ...derivedQuery, filter: own ? (r: R) => own(r) && hit(r) : hit };
      }
      local = deriveRows(ordered(), derivedQuery);
    }
    derived = laidOut();
    if (pview && pview.key !== laid) relayout();
    ranges?.settle();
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
          : { ids: [], anchor: null, ranges: clipped.ranges };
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
    flash?.look(writing);
    render();
    drawHeaders();
    restoreFocus(onAgain && again!.hidden ? grid : had);
    // Range mode counts once the server has given a count, so a search is not announced with the empty block the
    // window pads itself with until then.
    if (finding?.filters() && live) finding.say(open ? serverCount() : derived.count);
    if (live) options.onRowsChange?.(derived);
    // Reported last: the handler can read or set the grid, which by now draws the rows it answers with.
    if (dropped) options.onSelectionChange?.(dropped);
    if (live) pages?.reportPage();
    followDay();
  };

  /** Derives the rows again within a minute of the day changing, while a filter or a formatting rule moves with it. */
  let dayTimer: ReturnType<typeof setInterval> | undefined;
  const followDay = (): void => {
    clearInterval(dayTimer);
    const datesNow = (): string => {
      const now = dated();
      const marked = formats?.moving() ?? [];
      return now === state && !marked.length ? '' : JSON.stringify([now.filters, now.where, marked]);
    };
    const was = datesNow();
    if (was && !destroyed) dayTimer = setInterval(() => datesNow() !== was && refresh(), 60_000);
  };

  /** Rebuilds every cell after the visible columns, their order, widths, or sides changed. Focus follows its column id. */
  const relayout = (): void => {
    const had = focusedIn();
    const prevCol = focus.col;
    const folded = lay.folded.length;
    lay = layoutNow();
    finding?.refreshFinder();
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
    ranges?.cancelFill(false);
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
    if (details && (lay.folded.length || folded)) {
      details.redraw();
      rowAxis.setAxis(buildRowAxis(derived.rows.length));
      sizeBody();
      grid.setAttribute('aria-rowcount', rowCount());
    }
    const at = banding?.landing() ?? lay.cols.findIndex((c) => c.id === focusId);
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
    const made = next.calculated !== prev.calculated;
    if (made) recalculate(next);
    formats?.take(next.formatRules);
    state = made ? normalize(next) : pview ? keep(pview.settle(next)) : next;
    const folded = next.collapsedColumns !== prev.collapsedColumns;
    const columns = made || folded || next.columns !== prev.columns || next.collapsedBands !== prev.collapsedBands;
    if (columns) relayout();
    // Hiding or showing a column changes which records the search matches, so a filtering search derives again.
    if (next.sort !== prev.sort || next.filters !== prev.filters || next.where !== prev.where || next.group !== prev.group || next.formatRules !== prev.formatRules || made || folded || (columns && finding?.filters())) refresh();
    else drawHeaders();
    options.onColumnStateChange?.(state);
  };

  const toggle = (i: number): void => {
    const row = derived.rows[i];
    if (row?.kind === 'group' && row.footer) return;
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
    err instanceof AmbiguousTimeError ? (options.timeEditorMessages?.ambiguousTime ?? TIME_MESSAGES.ambiguousTime)(err.zone) : msgs.writeFailed(err);

  /** The record's parent in the tree, or null. */
  const parentOf = (id: Id): Id | null => {
    const r = source.get(id);
    const p = r === undefined ? null : (query.parent?.(r) ?? null);
    return p !== null && source.get(p) !== undefined ? p : null;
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
    if (!moves || sorts()) return source;
    const ids = moves.rankedIds();
    return { ids: () => ids, get: (id) => source.get(id) };
  };

  const adopt = (next: GridSelection | GridQuerySelection): void => {
    value = next;
    all = next.all ?? null;
    sel = next.all ? { ids: [], anchor: next.anchor, ranges: next.ranges } : next;
    selRows = new Set(sel.ids);
    except = new Set(next.all?.except);
    ranges?.adopt(next.ranges);
  };

  /** Whether row selection holds the record: in a query selection every record but the ones taken out. */
  const picked = (id: Id): boolean => (all ? !except.has(id) && selectable(id) : selRows.has(id));

  /** Re-reads where the active range is shown after the selection, rows, or columns changed. */
  function measure(): void {
    const last = sel.ranges.at(-1);
    activeRect = last ? rectOf(last, pos) : null;
    stats?.look();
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
    if (prev.all) return msgs.rowsSelected(next.ids.length);
    return next.ids !== prev.ids ? msgs.rowsSelected(next.ids.length) : '';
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
    if (next.all || next.ids.every(selectable)) return next;
    const ids = next.ids.filter(selectable);
    return { ...next, ids: ids.length === sel.ids.length && ids.every((id, i) => id === sel.ids[i]) ? sel.ids : ids };
  };

  /**
   * A selection given from outside, as this grid can hold it. A grid that makes no query selection cannot show one,
   * and neither can one whose window answers with other records: both take the rows they can read, which is none.
   * A query that only sorts differently holds the same records, so it is taken, carrying the query the grid sends.
   */
  const taken = (input: GridSelectionInput): GridSelection | GridQuerySelection => {
    const next = selectionOf(input);
    if (!next.all) return selectableOnly(next);
    if (!allQuery || (range && rowsKeyOf(next.all.query) !== range.rowsKey)) return { ids: [], anchor: next.anchor, ranges: next.ranges };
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
    if (allQuery) return apply(all ? { ids: [], anchor: sel.anchor, ranges: sel.ranges } : wholeQuery());
    const ids = filteredIds();
    const on = selectedFiltered() < ids.length;
    // Clearing also drops rows the filter hides or an earlier range query received. Kept, they would turn checked into mixed and the header could never clear.
    apply(setRows(sel, on ? ids : sel.ids, on));
  };

  /** The whole of the current server query as the selection, nothing taken out. Range mode with `selectAll: 'query'` only. */
  const wholeQuery = (): GridQuerySelection => ({ all: { query: range?.query ?? { sort: state.sort, filters: dated().filters, zone }, except: [] }, anchor: sel.anchor, ranges: sel.ranges });

  /** A row toggle: out of the query selection, or back into it, in place of adding an id to a list. */
  const flipRow = (id: Id): GridSelection | GridQuerySelection =>
    all ? (selectable(id) ? flipExcept({ all, anchor: sel.anchor, ranges: sel.ranges }, id) : value) : toggleRow(sel, id);

  /** The cells between two corners, with every column the corners' own cells cover. */
  const span = (from: CellFocus, to: CellFocus): CellRange | null => {
    const ends = [from, to].flatMap((f) => (spans ? [spans.head(f.row, f.col), spans.end(f.row, f.col)] : [f.col]));
    const [low, high] = [Math.min(...ends), Math.max(...ends)];
    // The corner the gesture started at stays the first column, which is what the next Shift+arrow measures from.
    const back = to.col < from.col;
    return rangeBetween(derived.rows, lay.cols.map((c) => c.id), { row: from.row, col: back ? high : low }, { row: to.row, col: back ? low : high }, TOOLS);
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

  /** A cell a paste or fill is about to write: the record it goes on, which `validate` reads, and the text a paste took it from. */
  /** Writes every cell in one source transaction, which a Store keeps as one undo step. Returns the cells written. */
  const write = (all: readonly CellWrite<R>[]): number => {
    const cells = all.filter((c) => opens(c.def, c.id));
    if (!cells.length || !source.transact) return 0;
    writing = true;
    try {
      source.transact((draft) => {
        for (const { id, def, value } of cells) {
          const set = def.set;
          // The value the cell already holds is no edit: it would take an undo step and go to the server.
          if (set) draft.update(id, (r) => (sameValue(def.value(r), value) ? r : set(r, value)));
        }
      });
    } finally {
      writing = false;
    }
    return cells.length;
  };

  /** `write` for paste and fill: a throw is announced (`failed`) and returns null. A Store has then applied nothing. */
  const tryWrite = (cells: readonly CellWrite<R>[]): number | null => {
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
  const writeChecked = (cells: readonly Pasted<R>[], refused: CellError[], done: (written: number | null, refused: readonly CellError[]) => void): void => {
    const mine = ++gesture;
    /** Tells the ids `1` and `'1'` apart, which are two records. */
    const key = (c: Pasted<R>): string => JSON.stringify([c.def.id, c.id]);
    const keep: Pasted<R>[] = [];
    const waiting: PromiseLike<unknown>[] = [];
    const deny = (c: Pasted<R>, why: string): void => void refused.push({ row: c.id, col: c.def.id, text: c.text ?? text(c.value), message: why });
    const mineStill = (c: Pasted<R>): boolean => held.get(key(c)) === mine;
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
  const fill = (from: Rect, t: { readonly down: boolean; readonly at: number }, done?: () => void): void => {
    const rows = recordsBetween(derived.rows, from.top, from.bottom);
    const cols = dataCols(from.left, from.right);
    const get = (id: Id): R => source.get(id) as R;
    /** The values to go on from: what a wider cell covers is not there to be copied. */
    const seen = (ids: readonly Id[], from: readonly Column<R>[]): Scalar[] => ids.flatMap((id) => from.flatMap((def) => (spans?.covered(id, def.id) ? [] : def.value(get(id)))));
    const cells: Pasted<R>[] = [];
    if (t.down) {
      const targets = recordsBetween(derived.rows, from.bottom + 1, t.at);
      for (const def of cols) {
        const own = seen(rows, [def]);
        if (!def.set || !own.length) continue;
        const values = fillValues(own, targets.length);
        targets.forEach((id, k) => cells.push({ id, def, value: values[k] ?? null, record: get(id) }));
      }
    } else {
      const targets = dataCols(from.right + 1, t.at);
      for (const id of rows) {
        const own = seen([id], cols);
        if (!own.length) continue;
        const values = fillValues(own, targets.length);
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

  /** What a copy takes. A number without a `format` is in the grid's locale, so what reads it there, this grid too, takes it for the same number. */
  const display = (def: Column<R>, r: R): string => {
    const v = def.value(r);
    return def.format ? def.format(v, r) : typeof v === 'number' && def.type === 'number' && !def.parse && !def.options ? read.write(v) : text(v);
  };

  /**
   * Pasted (`pasted`) or typed text as the cell's value, or an Error naming why it is refused: the column's `parse`,
   * else one of its `options` by the label the editor shows and then by the value's own text, else the default for its
   * `type`, which reads numbers and days as the grid shows them (`LocalRead`). Empty text clears the cell whatever the
   * type, an `options` column included, so a copied block with an empty cell pastes back. Typed text of a number comes
   * from an editor of the app, which hands over the plain form, such as the value of a native number input; the built-in
   * editor gives the number itself.
   */
  const valueOf = (def: Column<R>, t: string, record: R, pasted = false): Scalar | Error => {
    if (def.parse) return def.parse(t, record);
    if (def.options) {
      const s = t.trim();
      const byLabel = def.options.findIndex((v) => optionText(def, v, record) === s);
      const at = byLabel >= 0 ? byLabel : def.options.findIndex((v) => text(v) === s);
      if (at >= 0) return def.options[at] as Scalar;
      return s === '' ? null : new Error(msgs.notOption(t));
    }
    return parseByType(def.type ?? 'text', t, msgs, read, (s) => (pasted ? undefined : plainNumber(s)) ?? read.number(s, def, record, pasted));
  };

  /** The value a cell of this page was copied from, where this column holds such values and shows it as the same text. */
  const copiedValue = (def: Column<R>, t: string, record: R, v: Scalar | undefined): Scalar | undefined => {
    if (def.parse || def.options || v === undefined || v === null) return undefined;
    const fits = def.type === 'number' ? typeof v === 'number' : def.type === 'date' && typeof v === 'string' && !(parseByType('date', v, msgs) instanceof Error);
    return fits && (def.format ? def.format(v, record) : typeof v === 'number' ? read.write(v) : v) === t ? v : undefined;
  };

  /** The ranges (Excel's multiple-selection rule), else the selected rows, else the focused cell. */
  const copied = (headers?: boolean): Copied<R> | null => {
    let rows: readonly Id[];
    let cols: readonly string[];
    if (sel.ranges.length) {
      const block = copyBlock(sel.ranges, pos);
      if (!block) {
        if (sel.ranges.length > 1) announce(msgs.copyNeedsShape);
        return null;
      }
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
    const taken = cols.map((c) => byId.get(c) as Column<R>);
    const cells = rows.map((id) => {
      const record = source.get(id) as R;
      return taken.map((c) => (spans?.covered(id, c.id) ? '' : display(c, record)));
    });
    const block = { rows, cols: taken, cells: headers ? [taken.map((c) => c.header), ...cells] : cells };
    const values = rows.map((id) => taken.map((c) => (spans?.covered(id, c.id) ? null : c.value(source.get(id) as R))));
    lastCopy = { text: sameLines(toTsv(block.cells)), values: headers ? [[], ...values] : values };
    return block;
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
    const cells: Pasted<R>[] = [];
    const errors: CellError[] = [];
    const held = lastCopy?.text === sameLines(tsv) ? lastCopy.values : undefined;
    rows.forEach((id, i) => {
      const record = source.get(id) as R;
      cols.forEach((def, j) => {
        const t = block[i % h]?.[j % w];
        if (t === undefined || !def.set || spans?.covered(id, def.id)) return;
        const value = copiedValue(def, t, record, held?.[i % h]?.[j % w]) ?? valueOf(def, t, record, true);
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
    const { wrap, spot } = session;
    const had = inEditor(focused());
    unwatchFocus();
    session.control.destroy?.();
    session = null;
    wrap.parentElement?.removeAttribute('data-editing');
    wrap.remove();
    if (parts.fold) queueMicrotask(() => void (destroyed || refold()));
    if (spot) return spot.done(had);
    const i = derived.indexOf(cell.row);
    const slot = mounted.get(i);
    if (slot) draw(slot, i);
    if (had) cellAt(focus)?.focus({ preventScroll: true });
  };

  /** Shows the session state on the editor: the error or pending message, aria-invalid, aria-busy. */
  const paintEditor = (): void => {
    if (!session) return;
    const note = edit.kind === 'error' ? edit.message : edit.kind === 'validating' ? msgs.checking : '';
    if (session.many) session.many.paint(edit.kind, note);
    else noteEditor(session, edit.kind === 'idle' ? '' : (defOf(edit.cell.col)?.header ?? ''), edit.kind, note);
  };
  const noteEditor = ({ control, msg }: Editor, label: string, kind: string, note: string): void => {
    msg.textContent = note;
    msg.hidden = !note;
    msg.toggleAttribute('data-pending', kind === 'validating');
    const states: Record<string, string | null> = {
      'aria-invalid': kind === 'error' ? 'true' : null,
      'aria-busy': kind === 'validating' ? 'true' : null,
      'aria-describedby': note ? msg.id : null,
    };
    if (control.aria) {
      control.aria(Object.fromEntries(Object.entries({ 'aria-label': label || null, ...states }).filter((e): e is [string, string] => e[1] !== null)));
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

  const inSession = (t: Element): boolean => session !== null && (session.many ? session.many.has(t) : session.wrap.contains(t));

  /** The innermost element a focus event started on, which a shadow root otherwise hides behind its host. */
  const sourceOf = (e: Event): Element | null => (e.composedPath()[0] as Element | undefined) ?? (e.target as Element | null);

  /** The one place the edit session changes. Returns false when the event did not apply. */
  const dispatch = (event: EditEvent<After>): boolean => {
    const prev = edit;
    const many = session?.many;
    edit = transition(edit, event);
    if (edit === prev) return false;
    if (edit.kind === 'idle' && prev.kind !== 'idle') {
      closeEditor(prev.cell);
      many?.end(event.type === 'written');
    }
    else paintEditor();
    if (edit.kind === 'error') announce(edit.message);
    return true;
  };

  /** Puts focus back in the open editor, scrolling its cell into view. */
  const reopen = (): void => {
    if (session?.spot) return focusEditor(session.control);
    if (session?.many) return session.many.focus();
    const at = editAt();
    if (!session || at.row < 0 || at.col < 0) return;
    setFocus(at, true);
    focusEditor(session.control);
  };

  /** Ends a session whose cell went away under it (record removed or hidden, column removed or hidden), and notices a write from elsewhere. */
  function checkEdit(): void {
    if (edit.kind === 'idle' || !session) return;
    const { many } = session;
    const def = defOf(edit.cell.col);
    const record = source.get(edit.cell.row);
    const header = def?.header ?? edit.cell.col;
    const away = derived.indexOf(edit.cell.row) < 0;
    if (def && away && edit.kind === 'validating' && whole.indexOf(edit.cell.row) >= 0) {
      // On another page while its check runs: the answer still writes it, out of a row that shows another record now.
      if (many) return many.detach();
      session.wrap.parentElement?.removeAttribute('data-editing');
      session.wrap.remove();
      return;
    }
    if (!def || record === undefined || away || (many ? many.lost() : session.spot ? !session.spot.box.isConnected : !lay.index.has(edit.cell.col) || spans?.covered(edit.cell.row, edit.cell.col))) {
      dispatch({ type: 'cancel' });
      announce(msgs.editDiscarded(header));
      return;
    }
    if (edit.kind === 'committing') return;
    if (many) return many.look();
    if (!opens(def, edit.cell.row)) {
      dispatch({ type: 'cancel' });
      return announce(msgs.editRefused(header));
    }
    const now = def.value(record);
    if (Object.is(now, session.seen)) return;
    session.seen = now;
    announce(msgs.changedElsewhere(header, (def.screen ?? text)(now)));
  }

  const makeEditor = (def: Column<R>, record: R, value: Scalar, typed: string | null, changed: () => void): Editor => {
    const name = editorName(def);
    const factory = editors[name];
    if (!factory) throw new Error(`No cell editor named "${name}"`);
    const control = factory({
      doc,
      column: def,
      record,
      value,
      typed,
      changed,
      numbers: { write: read.write, read: (t) => parseByType('number', t, msgs, read, (s) => read.number(s, def, record)) },
      time: { zone, calendar: options.calendar, messages: options.timeEditorMessages ?? {}, floating: def.floating?.(record) ?? false, recordZone: def.recordZone?.(record), duration: def.basis, dateGrid, segmentedInput: options.segmentedInput, locale, hourCycle, calendarSystem, weekStart },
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
    return { wrap, control, msg };
  };

  const begin = (next: Session, cell: { readonly row: Id; readonly col: string }): void => {
    session = next;
    watchFocus();
    dispatch({ type: 'start', cell });
  };

  /**
   * Opens the editor on the focused cell. `typed` is the key that started it (it replaces the
   * value); `value` overrides the starting value (a checkbox toggle). False when the cell is not
   * editable. With a session already open, focus goes back to it instead. `at` is another cell to edit, which gets the focus.
   */
  const startEdit = (typed: string | null, value?: Scalar, spot?: Spot<R>, at: CellFocus = focus): boolean => {
    if (session) {
      reopen();
      return true;
    }
    const row = spot ? derived.rows[derived.indexOf(spot.id)] : derived.rows[at.row];
    const def = spot ? spot.def : lay.cols[at.col];
    if (row?.kind !== 'record') return false;
    const takes = opens(def, row.id);
    // Enter on a cell that takes no edit still opens the row's others; a typed key has no cell to go to.
    if (rows && options.rowEditing && value === undefined && def && !TOOLS.has(def.id) && (takes || typed === null)) return rows.start(row.id, def.id, typed);
    if (!takes) return false;
    const record = source.get(row.id) as R;
    // An editor may report a change while it is built, such as the duration editor taking the typed key; no session owns it yet.
    let own: Editor | null = null;
    own = makeEditor(def, record, value === undefined ? def.value(record) : value, typed, () => void (session && session.control === own?.control && dispatch({ type: 'input' })));
    const { wrap, control } = own;
    begin({ ...own, seen: def.value(record), spot }, { row: row.id, col: def.id });
    if (spot) {
      spot.box.dataset.editing = '';
      spot.box.append(wrap);
    } else setFocus(at, true);
    focusEditor(control);
    const el = control.el;
    if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type === 'text')) el.setSelectionRange(el.value.length, el.value.length);
    return true;
  };

  const writeEdit = (s: Extract<EditState<After>, { kind: 'committing' }>, steal: boolean): void => {
    try {
      write((session?.many?.cells() as CellWrite<R>[] | undefined) ?? [{ id: s.cell.row, def: defOf(s.cell.col) as Column<R>, value: s.value }]);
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

  const readDraft = (control: CellEditor, def: Column<R>, record: R): Scalar | Error => {
    try {
      const draft = control.read();
      return draft === undefined ? new Error(msgs.incomplete) : typeof draft === 'string' ? valueOf(def, draft, record) : draft;
    } catch (err) {
      return new Error(message(err));
    }
  };
  const checkValue = (def: Column<R>, value: Scalar | Error, record: R): string | null | PromiseLike<string | null> => {
    try {
      return value instanceof Error ? value.message : (def.validate?.(value, record) ?? null);
    } catch (err) {
      return message(err);
    }
  };

  /**
   * Parses and validates the draft, then writes it as one transaction and moves focus to `then`.
   * An invalid draft keeps the editor open; `steal` puts focus back in it, which a commit caused by
   * focus leaving the editor does not do.
   */
  const commitEdit = (then: After, steal = true): void => {
    if ((edit.kind !== 'editing' && edit.kind !== 'error') || !session) return;
    const { cell } = edit;
    const { many } = session;
    const def = defOf(cell.col) as Column<R>;
    const record = source.get(cell.row) as R;
    const parsed = many ? null : readDraft(session.control, def, record);
    const token = ++attempts;
    dispatch({ type: 'commit', then, token });
    const value = parsed instanceof Error ? null : parsed;
    const settle = (msg: string | null): void => {
      if (!dispatch({ type: 'validated', token, message: msg, value })) return;
      if (edit.kind === 'committing') return writeEdit(edit, steal);
      checkEdit();
      if (steal) reopen();
    };
    const check = many ? many.check() : checkValue(def, parsed, record);
    if (check === null || typeof check === 'string') return settle(check);
    announce(msgs.checking);
    check.then(settle, (err: unknown) => settle(message(err)));
  };

  /** The neighbor of the edit cell `dr` rows down and `dc` columns right, clamped to the grid. */
  const neighbor = (dr: number, dc: number): After => {
    if (session?.spot) return null;
    const at = editAt();
    const row = derived.rows[Math.min(Math.max(at.row + dr, 0), derived.rows.length - 1)];
    const col = lay.cols[Math.min(Math.max((dc > 0 && spans ? spans.end(at.row, at.col) : at.col) + dc, 0), lay.cols.length - 1)];
    return at.row >= 0 && row && col ? { row, col: col.id } : null;
  };

  /** Keys inside the cell editor: Escape cancels; Enter and Tab commit and move, Shift reverses. */
  const editKey = (e: KeyboardEvent): void => {
    // Safari sends the Enter that ends a composition after compositionend, with only keyCode 229 to mark it.
    if (e.isComposing || e.keyCode === 229 || !session || session.control.ownsKey?.(e)) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      dispatch({ type: 'cancel' });
    } else if (session.many) {
      session.many.key(e);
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
      // A cell over several columns says nothing about the width of its first.
      if (!el || el.hasAttribute('aria-colspan')) continue;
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

  const stepped = (id: string, step: -1 | 1): ColumnState => banding?.step?.(id, step) ?? moveStep(state, id, step);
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
    // Labels name the side on screen: in RTL the start side, pin 'start', is on the right.
    const [toStart, toEnd] = rtl ? [msgs.pinRight, msgs.pinLeft] : [msgs.pinLeft, msgs.pinRight];
    const [backward, forward] = rtl ? [msgs.moveRight, msgs.moveLeft] : [msgs.moveLeft, msgs.moveRight];
    if (pin !== 'start') places.push([toStart, () => commit(setPin(state, id, 'start'))]);
    if (pin !== 'end') places.push([toEnd, () => commit(setPin(state, id, 'end'))]);
    if (pin) places.push([msgs.unpin, () => commit(setPin(state, id, null))]);
    // The pivot gives the order of its columns and which ones there are.
    if (!pivot) {
      // The chevrons point the way the column moves on screen; an RTL grid mirrors them with the labels.
      if (stepped(id, -1) !== state) places.push([backward, () => commit(stepped(id, -1)), 'chevron-left']);
      if (stepped(id, 1) !== state) places.push([forward, () => commit(stepped(id, 1)), 'chevron-right']);
    }
    if (sizable) {
      places.push([msgs.autosize, () => autosize(id), 'maximize']);
      places.push([msgs.resizeWithKeyboard, () => startKeyResize(id)]);
    }
    if (!pivot) {
      places.push([msgs.manageColumns, () => openColumnsPanel(cellAt(focus) ?? grid), 'settings']);
      if (setHidden(state, id, true) !== state) hide.push([msgs.hideColumn, () => commit(setHidden(state, id, true)), 'minus']);
    }
    // A date column's no date and has date live here, not in its filter cell, so the two dates keep their width.
    const blanks: Item[] = [];
    const f = filterOf(state, id);
    if (filterRow && !pivot && def.filterable !== false && (def.type === 'date' || (def.type === 'number' && (!open || served(id).some((k) => k === 'compare' || k === 'blank'))))) {
      const run = (): void => {
        choosing.add(id);
        filterCells.get(d)?.remove();
        filterCells.delete(d);
        drawHeaders();
        filterCells.get(d)?.querySelector('select')?.focus();
      };
      blanks.push([msgs.filterCondition, run, 'filter']);
    }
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
    const formulas: Item[] = pivot ? [] : (calc?.items(core, calc, id, anchor) ?? []);
    const marks: Item[] = formats?.items(id, anchor) ?? [];
    const rows = [sorts, blanks, groups, formulas, marks, places, hide].filter((g) => g.length).flatMap((g, i) => [...(i ? [separator()] : []), ...g.map(([label, run, name]) => menuItem(label, run, name))]);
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
    const f = filterOf(state, def.id);
    const gone = new Set(f?.kind === 'set' ? f.values.filter((v) => !seen.has(v)) : []);
    for (const v of gone) seen.set(v, optionText(def, v));
    // Names are listed in the order of the names. A value the locale writes (a number, a date, a time) keeps the
    // order of the value, which its text does not hold: `16.11.2026` comes before `19.10.2026` as text.
    const values = [...seen.keys()].sort(def.screen ? byText : (a, b) => byText(seen.get(a) ?? null, seen.get(b) ?? null));
    const labels = values.map((v) => seen.get(v) || msgs.empty);
    const list = setFilterList(doc, def.header, values, labels, f?.kind === 'set' ? f.values : values, gone, msgs, (chosen) => {
      const next = chosen && { kind: 'set' as const, values: chosen };
      commit(setFilter(state, def.id, next));
      labelSetButton(button, def.header, next ?? undefined, msgs);
    }, announce);
    pop.open(button, 'dialog', msgs.filterValues(def.header), [list.el], () => {
      list.destroy();
      button.focus({ preventScroll: true });
    });
    list.show();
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
    const d = lay.index.get(r.id) ?? -1;
    const def = lay.cols[d];
    const width = lay.widths[d];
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

  /** Header keys: sort, column menu, reorder. */
  const headerKey = (e: KeyboardEvent): boolean => {
    const def = lay.cols[focus.col];
    if (!def) return false;
    if (e.altKey && e.key === 'ArrowDown') openMenu(focus.col);
    else if (!pivot && (e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) commit(stepped(def.id, arrow(e.key) === 'ArrowLeft' ? -1 : 1));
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
    if (inSession(target)) return editKey(e);
    if (inContent(target)) return void details?.detailKey(e);
    const fcell = target.closest<HTMLElement>('.fs-grid-fcell');
    if (fcell && fcell !== target) return editorKey(e, fcell);
    if (resizing && resizeKey(e, resizing)) return;
    if (ranges?.key(e)) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && commandKey(e)) {
      e.preventDefault();
      return;
    }
    if (details?.detailKey(e)) return;
    if (banding?.key(e) || (focus.row === HEAD && headerKey(e))) return;
    const row = derived.rows[focus.row];
    if (moves?.key(e) || notes?.key(e)) return;
    if (row?.kind === 'record' && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && details?.rowKey(e, row.id)) return;
    if ((e.key === 'Enter' || e.key === ' ') && !row && errorAt(focus.row) !== undefined) {
      e.preventDefault();
      range?.win.retry();
      return;
    }
    let key = NAV[arrow(e.key)];
    if (key && (e.ctrlKey || e.metaKey) && (key === 'Home' || key === 'End')) key = key === 'Home' ? 'CtrlHome' : 'CtrlEnd';
    if (key) {
      e.preventDefault();
      if (row?.kind === 'group' && ACROSS.has(key) && !totals) return;
      const from = focus.row;
      const at = moveFocus({ row: from + top, col: row?.kind === 'group' && totals ? totals.from(key, focus.col) : spans ? spans.from(key, focus.row, focus.col) : focus.col }, key, { rows: derived.rows.length + top + foot, cols: lay.cols.length, pageRows: pageRows(key) });
      const to = { row: Math.max(at.row - top, HEAD), col: at.col };
      const page = key === 'PageUp' || key === 'PageDown';
      if (e.shiftKey && cellSel && from >= 0) {
        if (to.row < 0 || to.row >= derived.rows.length) return;
        const r = ranges && span(ranges.anchorCell(), to);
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
    } else if (e.key === ' ' && row?.kind === 'record' && opens(lay.cols[focus.col], row.id) && (e.shiftKey || lay.cols[focus.col]?.type === 'number')) {
      // Shift+Space selects in a spreadsheet and types nothing. A space alone is no number: as the draft it would empty
      // the cell as soon as the focus goes, so it opens the editor on the value.
      e.preventDefault();
      if (!e.shiftKey) startEdit(null, undefined, undefined, ranges?.editCell());
    } else if ((e.key === 'Enter' || e.key === 'F2') && startEdit(null, undefined, undefined, ranges?.editCell())) {
      e.preventDefault();
    } else if ((e.key === 'Backspace' || e.key === 'Delete') && (ranges?.clearRange() || startEdit(''))) {
      e.preventDefault();
    } else if ([...e.key].length === 1) {
      const open = session;
      if (!startEdit(e.key, undefined, undefined, ranges?.editCell())) return;
      // A script cannot type into the sections of a date, so the browser does: the editor has the focus by now.
      const at = focused();
      const section = !open && at?.matches(DATE_SECTION);
      if (!section || !/^\p{Nd}$/u.test(e.key)) e.preventDefault();
      // Firefox has sent the key to the cell alone. What follows would fill the wrong sections, `15` the month, so the
      // cell opens with Enter or F2 only.
      if (section && at!.matches(NATIVE_DATE) && CSS.supports('-moz-appearance', 'none')) dispatch({ type: 'cancel' });
    }
  });

  // Firefox sends copy and paste to the body when focus is on an element that does not take text, such as a cell, so
  // the document listens and the grid acts while it holds focus.
  const copy = (e: ClipboardEvent): Copied<R> | null => {
    const at = focused();
    if (!grid.contains(at) || isEditor(at) || inContent(at)) return null;
    const block = copied(options.clipboard?.headers);
    // Ranges that do not line up copy nothing: WebKit's own copy of an empty selection would empty the clipboard.
    if (block || sel.ranges.length > 1) e.preventDefault();
    if (!block) return null;
    e.clipboardData?.setData('text/plain', toTsv(block.cells));
    e.clipboardData?.setData('text/html', toHtml(block.cells));
    announce(msgs.copied(block.rows.length, block.cols.length));
    return block;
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

  body.addEventListener('pointerdown', (e) => {
    press = null;
    const t = e.target as Element;
    if (inSession(t) || detailOf(t)) return;
    if (session && e.button === 0) {
      // Keeps focus in the editor, so a rejected value leaves the user in it; the commit moves focus.
      e.preventDefault();
      if (!session.many?.holds(t)) commitEdit(afterOf(t));
      return;
    }
    ranges?.cancelFill();
    if (e.button !== 0) return;
    const tog = t.closest('.fs-grid-toggle');
    if (tog) {
      // The chevron is a button, so a screen reader can press it. A pointer press still leaves the focus on the cell,
      // where it lands today and where a redraw can put it back: the button belongs to another row after one.
      e.preventDefault();
      tog.closest<HTMLElement>('.fs-grid-cell')?.focus({ preventScroll: true });
      return;
    }
    if (ranges?.press(e)) return;
    const on = pressed(t);
    if (!on) return;
    // As on a chevron: the focus goes to the cell, not to the button in it.
    if (t.closest('.fs-grid-grip,.fs-grid-open')) {
      e.preventDefault();
      (on.cell as HTMLElement).focus({ preventScroll: true });
    }
    if (lay.cols[on.at.col]?.id === DETAIL_COLUMN) return;
    if (lay.cols[on.at.col]?.id === MOVE_COLUMN) {
      moves?.press(e, on.row.id);
      return;
    }
    press = { at: on.at, anchor: focus.row, touch: e.pointerType === 'touch', settled: focused() === on.cell };
    if (!(rowSel || cellSel)) return;
    // The checkbox column waits for the click: a screen reader's press sends one, and the box's own activation on it
    // would undo what this handler had selected, leaving the box showing the opposite of the selection.
    if (lay.cols[on.at.col]?.id === SELECT_COLUMN) return;
    if (cellSel) ranges?.startRange(e, on.at);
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
    if (inSession(t) || detailOf(t)) return;
    const on = pressed(t);
    if (!on) return;
    if (lay.cols[on.at.col]?.id === DETAIL_COLUMN) return details?.toggleDetail(on.row.id);
    if (lay.cols[on.at.col]?.id === MOVE_COLUMN) {
      moves?.click(on.at.row);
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
      const row = derived.indexOf(details?.idOfDetail(detail) as Id);
      if (row >= 0 && row !== focus.row) setFocus({ row, col: focus.col }, false);
      return;
    }
    const cell = (e.target as Element).closest('.fs-grid-cell');
    const rowEl = cell?.parentElement;
    if (!cell || !rowEl) return;
    const band = bandRows.indexOf(rowEl);
    const row = band >= 0 ? band - top : rowEl === head ? HEAD : rowEl === filterRow ? -1 - over : rowEl === footRow ? (over ? -1 : derived.rows.length) : rowIndex(rowEl);
    const col = cell.classList.contains('fs-grid-group') || cell === cellAt(focus) ? focus.col : colOf(cell);
    if (row !== focus.row || col !== focus.col) setFocus({ row, col }, false);
  });

  body.addEventListener('dblclick', (e) => {
    const t = e.target as Element;
    const cell = t.closest('.fs-grid-cell');
    if (inSession(t) || detailOf(t) || !cell?.parentElement || cell.classList.contains('fs-grid-group') || t.closest('.fs-grid-toggle')) return;
    setFocus({ row: rowIndex(cell.parentElement), col: colOf(cell) }, true);
    startEdit(null);
  });

  /** The record a gesture is on: the one a body row holds. Null on a header, a group row, a detail, or a row not arrived. */
  const recordHit = (t: Element): Omit<OpenInfo<R>, 'event'> | null => {
    const cell = detailOf(t) ? null : t.closest('.fs-grid-cell');
    if (!cell?.parentElement || !body.contains(cell)) return null;
    const row = derived.rows[rowIndex(cell.parentElement)];
    const record = row?.kind === 'record' ? (source.get(row.id) as R | undefined) : undefined;
    return record === undefined ? null : { id: (row as { readonly id: Id }).id, record, part: 'row' };
  };
  const offMenu = options.onMenu && watchMenu<R>(grid, recordHit, options.onMenu);
  if (options.onOpen) {
    const onOpen = options.onOpen;
    /** A gesture inside one of these opens nothing: it is typing, or a control the app or the grid drew in the cell. */
    const INSIDE = 'input,select,textarea,button,a[href],.fs-grid-editor,.fs-grid-note';
    /** Reports the open, and keeps the gesture from the grid's own handlers for it once the app took it. */
    const open = (e: Event): void => {
      const t = e.target as HTMLElement;
      const hit = t.isContentEditable || t.closest(INSIDE) ? null : recordHit(t);
      if (!hit) return;
      onOpen({ ...hit, event: e });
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
        if (drop) commit(banding?.beside?.(id, drop.id, drop.after) ?? moveBeside(state, id, drop.id, drop.after));
      },
      cancel: clear,
    });
  };

  head.addEventListener('pointerdown', (e) => {
    const t = e.target as Element;
    const cell = t.closest('[role=columnheader]');
    if (e.button !== 0 || !cell || (pivot && !t.closest('.fs-grid-resizer'))) return;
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

  const cancelEdit = (): void => void dispatch({ type: 'cancel' });
  const core: Core<R> = {
    actOn, adopt, announce, apply, ariaRow, arrow, backToCell, begin, body, bodyTop, branched, bring, cellAtPoint, cellSel, cancelEdit, checkEdit, checkValue, colAxis, columnsFor, commitEdit, connection, container, copied, copyEvent: copy, dataCols, dated, defOf, doc, drawGroup, drawHeaders, drawRecord, drawValue, edgeScroll, editInput: () => void dispatch({ type: 'input' }), editingId, editIn: (id, def, box, done) => void startEdit(null, undefined, { id, def, box, done }), errorAt, failed, fill, focusEditor, focusRect, focused, focusedIn, grid, head, bandRows, bandCells, groupText, headHeight, heldStill, isData, isPinned, isTree, loadComputed, makeCell, makeEditor, makeFootCell, menuItem, message, mounted, msgs, nameOf, noteEditor, open, openDetail: (id) => void (details && !details.openIds().includes(id) && details.toggleDetail(id)), opens, options, ordered, parentOf, pinTop, pinnedBottom, pinnedTop, pivot, pop, pos, readDraft, redrawDetails: () => details?.redraw(), refresh, release, relayoutRows, render, restoreFocus, reveal, rowAt, rowAxis, rowCount, rowPos, rowSize, rowTop, rowsKeyOf, rtl, scrollToY, searchWords: () => finding?.words() ?? null, setFocus, setToggle, show, source, span, staleShown, stuckOver, sx, commit, focusHead: (id) => setFocus({ row: HEAD, col: lay.index.get(id) ?? 0 }, true), sync, toPage, toWhole, toggle, toggled, track, valueOf, view, wideCell, withToggle, writable, writeChecked, zone,
    get calc() {
      return calc;
    },
    get support() {
      return support;
    },
    get defs() {
      return defs;
    },
    get derived() {
      return derived;
    },
    get derivedQuery() {
      return derivedQuery;
    },
    get destroyed() {
      return destroyed;
    },
    get endGesture() {
      return endGesture;
    },
    get extent() {
      return rowCap.extent;
    },
    get focus() {
      return focus;
    },
    set focus(next) {
      focus = next;
    },
    get focusRow() {
      return focusRow;
    },
    set focusRow(next) {
      focusRow = next;
    },
    get foot() {
      return foot;
    },
    get footers() {
      return totals?.footers === true;
    },
    get groupBy() {
      return groupBy;
    },
    get goal() {
      return goal;
    },
    set goal(next) {
      goal = next;
    },
    get laid() {
      return laid;
    },
    get lay() {
      return lay;
    },
    get lines() {
      return lines;
    },
    set lines(next) {
      lines = next;
    },
    get local() {
      return local;
    },
    get pb() {
      return pb;
    },
    get plan() {
      return plan;
    },
    get placed() {
      return placed;
    },
    get pt() {
      return pt;
    },
    get top() {
      return top;
    },
    get pview() {
      return pview;
    },
    set pview(next) {
      pview = next;
    },
    get query() {
      return query;
    },
    set query(next) {
      query = next;
    },
    get range() {
      return range;
    },
    set range(next) {
      range = next;
    },
    get refused() {
      return refused;
    },
    set refused(next) {
      refused = next;
    },
    get rh() {
      return rh;
    },
    get rowClass() {
      return rowClass;
    },
    get sel() {
      return sel;
    },
    get selRows() {
      return selRows;
    },
    get session() {
      return session;
    },
    get skipped() {
      return skipped;
    },
    set skipped(next) {
      skipped = next;
    },
    get stamp() {
      return stamp;
    },
    set stamp(next) {
      stamp = next;
    },
    get state() {
      return state;
    },
    set state(next) {
      state = keep(next);
    },
    get wanted() {
      return wanted;
    },
    set wanted(next) {
      wanted = next;
    },
    get spans() {
      return spans;
    },
    get whole() {
      return whole;
    },
  };
  const startDetails = (): void => {
    if (!details && defs.some((c) => c.id === DETAIL_COLUMN)) details = parts.details?.(core, rowDetail);
  };
  if (options.autoHeight === true) tall = parts.tall?.(core);
  if (plan) {
    pivoting = plan.part(core);
    banding = plan.folds?.part(core);
  } else {
    startDetails();
    if (rowOrder) moves = parts.moves?.(core, rowOrder);
    sticky = options.stickyGroups === true ? parts.sticky?.(core) : (options as { [STICKY]?: (core: Core<R>) => StickyRows })[STICKY]?.(core);
    if (options.groupTotals) totals = parts.totals?.(core, options.groupTotals);
    if (open) server = parts.server?.(core);
    pages = parts.pages?.(core, page);
    ranges = parts.ranges?.(core);
    spans = parts.spans?.(core);
    if (options.flashChanges && !pivot) flash = parts.flash?.(core);
    if (options.rowNumbers) numbers = parts.numbers?.(core);
    banding = folds?.part(core);
    rows = parts.rowEdit?.(core);
    notes = (options.notes as unknown as ((core: Core<R>) => NotesPart<R>) | undefined)?.(core);
  }
  formats?.start(core);
  finding = parts.search?.(core);
  clip = parts.clipboard?.(core);
  stats = parts.summary?.(core);

  const unsubscribe = source.subscribe(refresh);
  const unsubscribeAggregates = connection?.subscribe(reaggregate);
  // `complete` turns true after the full load's store change, so the local pivot looks again once it is.
  if (pivot && connection && !connection.complete) connection.ready.then(() => !destroyed && refresh(), () => {});
  adopt(pivot || !options.selection ? EMPTY_SELECTION : taken(options.selection));
  finding?.start();
  relayout();
  refresh();
  live = true;
  // After `createGrid` returned, so the handler can reach the grid.
  if (pages?.page()) queueMicrotask(pages.reportPage);

  const api: Grid<R> = {
    getRows: () => derived,
    getSelection: () => value,
    setSelection(next) {
      ranges?.leave();
      const take = taken(next);
      const clipped = clipSelection(take.all ? { ids: [], anchor: take.anchor, ranges: take.ranges } : take, (id) => source.get(id) !== undefined, (id) => defs.some((c) => c.id === id));
      show(take.all ? { all: take.all, anchor: clipped.anchor, ranges: clipped.ranges } : clipped);
    },
    selectAll,
    getSelectionSummary: () => stats?.summary() ?? null,
    copy: async (o) => clip?.copy(o) ?? false,
    setColumns(columns) {
      define(columns, state);
      if (!pivot) startDetails();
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
      if (details && JSON.stringify(ids) !== JSON.stringify(details.openIds())) details.setOpen(ids);
    },
    getOpenDetails: () => details?.openIds() ?? [],
    setPage(next) {
      pages?.setPage(next);
    },
    getPage: () => pages?.pageInfo() ?? null,
    setSearch: (next) => finding?.setSearch(next) ?? false,
    findNext: (step) => finding?.findNext(step) ?? false,
    getFound: () => finding?.foundNow() ?? null,
    setQuery(next) {
      query = next;
      refresh();
    },
    editRow: (id, col) => rows?.edit(id, col) ?? false,
    openNote: (id, col) => notes?.open(id, col) ?? false,
    focusCell(row, col) {
      if (!session) return setFocus({ row, col }, true);
      const r = derived.rows[row];
      const c = lay.cols[col];
      commitEdit(r && c ? { row: r, col: c.id } : null);
    },
    scrollToRecord(id) {
      const at = whole.indexOf(id);
      if (at < 0) return false;
      pages?.turnToRow(at);
      revealRow(derived.indexOf(id));
      sync();
      return true;
    },
    getColumnState: () => state,
    getView: () => ({ ...viewOf(state, query, pivot), ...(details && { openDetails: details.openIds() }), ...(pages?.page() && { page: pages.page()! }) }),
    setColumnState(next) {
      recalculate(next);
      state = normalize(next);
      if (whereRefused) announce(msgs.whereRefused);
      relayout();
      refresh();
    },
    pinColumn(id, pin) {
      commit(setPin(state, id, pin));
    },
    getPivotRefusal: () => (refused === 'partial-data' || refused === 'too-large' ? refused : null),
    getPivotSeries: () => pivoting?.series() ?? NO_SERIES,
    getPivotFilter: (row, col) => pivoting?.filter(row, col) ?? null,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearInterval(dayTimer);
      unsubscribe();
      unsubscribeAggregates?.();
      range?.stop();
      releaseAll();
      session?.control.destroy?.();
      session = null;
      resize.disconnect();
      gauge.disconnect();
      details?.destroy();
      tall?.destroy();
      clip?.destroy();
      stats?.destroy();
      flash?.destroy();
      notes?.destroy();
      headGauge.disconnect();
      cancelAnimationFrame(headFramed);
      unsubscribeTheme();
      doc.removeEventListener('copy', copy);
      doc.removeEventListener('paste', pasted);
      unwatchFocus();
      offMenu?.();
      endGesture?.();
      pop.el.remove();
      liveRegion.remove();
      pivoting?.destroy();
      grid.remove();
    },
  };
  // A Gantt conflict question that saves a refused cell edit ends its editor; not public API.
  Object.defineProperty(api, Symbol.for('flowact.grid.cancelEdit'), { value: cancelEdit });
  // The filters in force as one test of a record, for the totals of the Gantt.
  Object.defineProperty(api, Symbol.for('flowact.grid.filter'), { value: () => derivedQuery.filter });
  /** What `gridSheet` writes: a pivot's own sheet, or the rows and columns to write. */
  const sheetNow = (format: SheetFormat, all?: boolean): Sheet | SheetView<R> => {
    if (open && !all) throw new Error('gridSheet is not available in range mode: the grid holds only the loaded rows. Read them with loadAllRows and pass them as `rows`');
    return pivoting?.sheet(options.label ?? msgs.sheet, placed, format) ?? sheetView();
  };
  /** The layout with the columns left out back in: what an export and an output draw does not depend on the screen. */
  const wideLay = (): Layout<R> => (lay.folded.length ? layoutOf(defs, settingsNow(), treeId()) : lay);
  const sheetView = (): SheetView<R> => ({
    name: options.label ?? msgs.sheet,
    layout: wideLay(),
    shown: wideLay().cols.flatMap((c) => (TOOLS.has(c.id) ? [] : [c.id])),
    column(id) {
      const col = TOOLS.has(id) ? undefined : defs.find((c) => c.id === id);
      const setting = settingsNow().find((c) => c.id === id);
      return col && setting ? [col, setting] : undefined;
    },
    treeId: treeId(),
    derived: whole,
    totalsOnTop: over === 1,
    groupTotals: totals && options.groupTotals,
    get: (id) => source.get(id) as R,
    picked,
    note: notes?.of,
    groupBy,
    messages: msgs,
  });
  /** The rows on the screen now, the pinned ones too. */
  const seenRows = (): number[] => {
    const at = rowPos();
    // A Gantt's own rows that stay are not in its output, which writes the rows both its panes are scrolled to.
    const kept = new Set(options.stickyGroups ? sticky?.stuckNow().map((s) => s.row) : []);
    const [y0, y1] = [at + pinnedTop() + kept.size * rh, at + rowViewport() - pinnedBottom()];
    return derived.rows.flatMap((_, i) => (isPinned(i) || kept.has(i) || (rowTop(i) < y1 && rowTop(i + 1) > y0) ? [i] : []));
  };
  STATE.set(api, () => [grid, wideLay(), source, rh, placed, pview, pivoting?.refusal ?? null, foot, { ...query, ...(groupBy && { groupBy }) }, staleShown, msgs, open, options.locale, heights, over, seenRows, whole, sheetNow, numbers?.of, range && { connection: connection!, query: range.query }, formats] satisfies GridState<R> as unknown as GridState<unknown>);
  return api;
}
