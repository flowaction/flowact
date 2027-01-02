import type { FormatTone } from './format-rules.ts';
import type { AggregateFn, BucketUnit, ColumnFilter, Row } from '@flowact/data';
import type { WallRange } from '@flowact/recurrence';
import type { SelectionSummary } from './parts/summary.ts';
import type { FormulaError } from './formula.ts';
import type { PivotShow } from './pivot.ts';

type TextOp = Extract<ColumnFilter, { kind: 'text' }>['op'];
type CompareOp = Extract<ColumnFilter, { kind: 'compare' }>['op'];

/**
 * Where `findNext` stands: the match it reached and how many there are, counted in rows from 1. `at` is 0 before the
 * first find, and `count` 0 when nothing matched. Declared here because a message takes it; `Grid.getFound` returns it.
 */
export interface GridFound {
  readonly at: number;
  readonly count: number;
}

/**
 * Replaceable texts: every label, name, and announcement the grid shows. The defaults are
 * English; a translation is a table passed as `messages`, with the plural rules of its language in the functions that
 * take a count. Date, time, and number cells follow `GridOptions.locale`.
 */
export interface GridMessages {
  /** Header of the checkbox column. */
  readonly selectColumn: string;
  readonly selectAll: string;
  readonly selectRow: string;
  /**
   * Name of the control that opens and shuts a tree row or a group row. Pressing it is the only way a screen reader on
   * a touch screen has to open a row, so it carries a name even though the chevron beside it is a picture.
   */
  toggleRow(collapsed: boolean): string;
  /** Tree column cell of the summary row, also in exports. A pivot's total row, total column, and subtotal columns. */
  readonly total: string;
  /** Sheet name of `gridSheet` when the grid has no `label`. */
  readonly sheet: string;
  /**
   * Name of an aggregate, before its value in the summary row and group rows, and after the column header in a pivot
   * value header. Keep it one word: a narrow column cuts it first.
   */
  aggregate(fn: AggregateFn): string;
  /** Text and title of a group row. `label` is its value, count, and aggregates, as in `North (12) · Cost sum 340`. */
  groupRow(label: string, row: Extract<Row, { kind: 'group' }>): string;
  /** Name of the row after a group under `groupTotals`. `group` is the text of the group's value. */
  groupTotal?(group: string): string;
  /** Added to the title of server aggregates that do not include the user's latest edits yet. */
  readonly staleAggregates: string;
  /** Range mode: a row whose block is loading. */
  readonly loading: string;
  loadError(message: string): string;
  readonly retry: string;
  /** Editor note and announcement while `validate` runs. */
  readonly checking: string;
  /** Edit and paste errors of text that does not parse as the column's type. */
  notNumber(text: string): string;
  notDate(text: string): string;
  notDateTime(text: string): string;
  /** Paste error of text that is not a length in a `duration` column's units. */
  notDuration(text: string): string;
  /** Paste and edit error of text that is neither the label nor the value of one of a column's `options`. */
  notOption(text: string): string;
  /** Editor note and announcement when committing a cell throws: its `set`, or the store refusing the transaction. */
  writeFailed(error: unknown): string;
  /** An editor holds a value it cannot read yet, such as a partly typed date. */
  readonly incomplete: string;
  editDiscarded(header: string): string;
  /** The cell stopped taking edits while its editor was open, by `editable` or read only. */
  editRefused(header: string): string;
  /** `value` is the cell's text, '' when empty. */
  changedElsewhere(header: string, value: string): string;
  /** The focused cell got another value from outside, with `flashChanges`. */
  cellChanged?(header: string, value: string): string;
  /** Paste and fill error of a cell whose value changed, or whose record went, while the column's asynchronous `validate` ran. `value` is the cell's text now, '' when empty or gone. */
  changedWhileChecking(header: string, value: string): string;
  /** Announced when a whole row opens for editing: the text of its tree column and how many cells take an edit. */
  rowEditing?(name: string, cells: number): string;
  /** Announced when a row is not written because of values in it: the header and the reason of each refused cell. */
  rowInvalid?(cells: readonly { readonly header: string; readonly message: string }[]): string;
  /** Announced when a row's edit ends: `cells` were written. */
  rowSaved?(cells: number): string;
  readonly rowCancelled?: string;
  /** The buttons that end a row's edit, for a user with no Enter or Escape key. */
  readonly saveRow?: string;
  readonly cancelRow?: string;
  readonly noneSelected: string;
  rangeSelected(rows: number, cols: number): string;
  rangesSelected(ranges: number, cells: number): string;
  rowsSelected(rows: number): string;
  /** The line of `selectionSummary`. `show` writes a number as the cells it comes from do. */
  selectionSummary?(summary: SelectionSummary, show: (n: number) => string): string;
  /** A query selection (`selectAll: 'query'`) while the grid does not know how many rows the query answers: `except` were taken out. */
  allSelected(except: number): string;
  /** `rejected` cells failed to parse or were refused by the column's `validate`, the first one's `message` naming why. */
  filled(cells: number, rejected?: readonly { readonly message: string }[]): string;
  /** Delete over a range: `cells` were cleared. Cells of a read-only column or record are in neither number. */
  cleared(cells: number, rejected?: readonly { readonly message: string }[]): string;
  /**
   * Alt+Enter on a range: fill mode from a source of `rows` by `cols` cells. `rtl` is true in a right-to-left grid,
   * where Shift with ArrowLeft extends the fill across and Shift with ArrowRight shrinks it.
   */
  fillMode(rows: number, cols: number, rtl?: boolean): string;
  /** Each fill mode step: `count` rows below or columns after the source, 0 for none. Columns after lie to the left when `rtl`. */
  fillTarget(count: number, down: boolean, rtl?: boolean): string;
  readonly fillCancelled: string;
  readonly pasteNeedsRange: string;
  /** `rejected` cells failed to parse or were refused by the column's `validate`, the first one's `message` naming why; `cutRows` and `cutCols` did not fit. */
  pasted(written: number, rejected: readonly { readonly message: string }[], cutRows: number, cutCols: number): string;
  readonly copyNeedsShape: string;
  copied(rows: number, cols: number): string;
  /** After a cut: `cells` were copied and cleared. Cells that take no edit are in neither number. */
  cut?(cells: number, rejected?: readonly { readonly message: string }[]): string;
  /** Ctrl/Cmd+Z or redo outside an editor. */
  history(kind: 'undo' | 'redo'): string;
  /** Range mode: header title and announcement of a column the server cannot sort by. */
  cannotSort(header: string): string;
  maxSort(max: number): string;
  readonly noServerFilter: string;
  cannotFilter(header: string): string;
  /**
   * Range mode: announced after `setColumnState` was given a filter tree the grid kept none of, because the server
   * does not take it or because a part of it was malformed or named a column that cannot be filtered. A tree whose
   * conditions are merely empty is silent, and so is the `columnState` the grid is created with.
   */
  readonly whereRefused?: string;
  /** Announced after a search that filters the rows: how many rows it kept. */
  rowsFound?(rows: number): string;
  /**
   * Announced after `findNext`: where the match it reached stands, the header of its column, and the cell's text.
   * `found` is null when the search matched no row, and `header` and `text` are then empty.
   */
  found?(found: GridFound | null, header: string, text: string): string;
  /** Announced when `setSearch` refuses: a pivot, or a range-mode server that does not take `ServerQuery.search`. */
  readonly cannotSearch?: string;
  /** Header of the column that `rowNumbers` adds. */
  readonly numberColumn?: string;
  /** Header of the column of handles that `rowOrder` adds. */
  readonly moveColumn?: string;
  /** Name of a row's handle and of the menu it opens. `name` is the text of the record's tree column. */
  moveRow?(name: string): string;
  /** The menu's moves: past the row above or below, out of the parent, into the row above. */
  readonly moveUp?: string;
  readonly moveDown?: string;
  readonly moveOut?: string;
  readonly moveIn?: string;
  /** Announced after a move of `rows` rows. `target` names the row they went before, after or into. */
  rowsMoved?(rows: number, place: 'before' | 'after' | 'into', target: string): string;
  /** Announced when a move is refused because a column or the query sorts the rows. */
  readonly moveSorted?: string;
  /** Announced when a move is refused because the user grouped the rows. */
  readonly moveGrouped?: string;
  /** Announced when a move is refused for the place: a locked row, another group, a row's own child, or `canDrop`. */
  readonly moveRefused?: string;
  /** Header of the column of buttons that `rowDetail` adds. */
  readonly detailColumn?: string;
  /** The button that edits a value shown in a row's detail, with its column's header. */
  editValue?(header: string): string;
  /** Name of the button that shows (`open`) or hides a record's detail. `name` is the text of the record's tree column. */
  toggleDetail?(open: boolean, name: string): string;
  /** Name of the detail area itself. */
  detailOf?(name: string): string;
  /** Name of the mark of a cell that has a note, which is also read with the cell. */
  readonly openNote?: string;
  /** Name of an open note and of its text field, with the cell's column header. */
  noteOn?(header: string): string;
  readonly editNote?: string;
  readonly deleteNote?: string;
  readonly saveNote?: string;
  readonly cancelNote?: string;
  /** Header name while several sort keys apply. */
  sortPriority(header: string, priority: number): string;
  columnMenu(header: string): string;
  readonly sortAscending: string;
  readonly sortDescending: string;
  readonly unsort: string;
  /** Column menu items that group by the column: by its value, and by a calendar unit of its dates. */
  readonly groupByColumn?: string;
  groupByUnit?(unit: BucketUnit): string;
  readonly ungroup?: string;
  /** Announced when the user groups or ungroups: the headers of the levels, the outermost first, none when nothing is grouped. */
  rowsGrouped?(headers: readonly string[]): string;
  readonly pinLeft: string;
  readonly pinRight: string;
  readonly unpin: string;
  readonly moveLeft: string;
  readonly moveRight: string;
  readonly autosize: string;
  readonly resizeWithKeyboard: string;
  readonly hideColumn: string;
  readonly manageColumns: string;
  /** Name of the column visibility panel. */
  readonly columns: string;
  filterValues(header: string): string;
  /** Name and placeholder of the search field over the set filter's values. */
  findValues?(header: string): string;
  readonly findPlaceholder?: string;
  /** The checkbox over the set filter's values: every value, or with `found` only those the search shows. */
  selectValues?(found: boolean): string;
  /** Announced while the set filter's values are searched: how many are left. Also shown in their place when none is. */
  valuesFound?(count: number): string;
  /** Set filter choice for empty cells, and a pivot cell of empty values or dates. */
  readonly empty: string;
  /** Header filter editors. */
  filterOperator(header: string): string;
  operator(op: TextOp): string;
  /** The operators of a number column. */
  compareNumber?(op: CompareOp): string;
  /** A number filter's choice of its two bounds. */
  readonly numberRange?: string;
  /** A filter's choices for empty cells and for the rest, in a text or number column. */
  readonly isBlank?: string;
  readonly isNotBlank?: string;
  /**
   * A date filter that moves with the day: the cells of `unit` from `from` to `to`, counted from the one that holds
   * today, 0. `week` 0 to 0 is this week, `day` -29 to 0 the last 30 days with today.
   */
  relativeDates?(unit: BucketUnit, from: number, to: number): string;
  /** Column menu item that puts the choice of operators in a number or date column's filter cell. */
  readonly filterCondition?: string;
  filter(header: string): string;
  readonly filterPlaceholder: string;
  minimum(header: string): string;
  maximum(header: string): string;
  from(header: string): string;
  to(header: string): string;
  /** A date filter's choices: between its two dates, only rows without a date, only rows with one. */
  readonly dateRange: string;
  readonly noDate: string;
  readonly hasDate: string;
  /** The filter group's clear button, shown while the column's filter has a value. */
  clearFilter(header: string): string;
  /** Set filter button: `count` values chosen, null for all. */
  setFilter(count: number | null): string;
  setFilterName(header: string, summary: string): string;
  /** A pivot week cell: `day` is the week's first day, as a pivot day cell names it. */
  pivotWeek(day: string): string;
  /** A pivot quarter cell: `quarter` 1 to 4 in the calendar the grid shows, `year` its year as a pivot year cell names it. */
  pivotQuarter(quarter: number, year: string): string;
  /** A pivot cell of one of the column's `ranges`: its first and last day, as a pivot day cell names them. */
  pivotRange(first: string, last: string, range: WallRange): string;
  /** A pivot cell of dates in none of the column's `ranges`. */
  readonly pivotOutside: string;
  /** A pivot cell of dates the column cannot read. */
  readonly pivotUnreadable: string;
  /** Header of a pivot's row header column: the row levels' column headers, the outermost first. */
  pivotRowHeader(headers: readonly string[]): string;
  /** Name of the countUnique aggregate in a pivot value header, after the column header. */
  readonly pivotCountUnique: string;
  /** What a value header adds when the value shows as a share or a running total (`GridPivotValue.show`). */
  pivotShare?(show: PivotShow): string;
  /** Shown in place of a pivot with more than `maxCells` cells, the number in the grid's locale. */
  pivotTooLarge(maxCells: string): string;
  /** Shown in place of a pivot the server does not compute while the store lacks records: in range mode, or before a full load arrives. */
  readonly pivotPartialData: string;
  /** Shown in place of a pivot whose server request failed, or whose answer does not fit the request. */
  pivotFailed(error: unknown): string;
  /** Shown above a server's pivot once the store changed after it was asked for. */
  readonly pivotStale: string;
}

const OPS: Record<TextOp, string> = { contains: 'contains', notContains: 'does not contain', equals: 'equals', notEquals: 'does not equal', startsWith: 'starts with', endsWith: 'ends with' };
const COMPARES: Record<CompareOp, string> = { equals: 'Equals', notEquals: 'Does not equal', greaterThan: 'Greater than', lessThan: 'Less than' };
const relativeText = (unit: BucketUnit, from: number, to: number): string => {
  const cells = (n: number): string => counted(n, unit);
  const cell = (n: number): string => (n < 0 ? `${cells(-n)} ago` : n > 0 ? `in ${cells(n)}` : unit === 'day' ? 'today' : `this ${unit}`);
  if (from === to && Math.abs(from) < 2) return unit === 'day' ? ['Yesterday', 'Today', 'Tomorrow'][from + 1]! : `${['Last', 'This', 'Next'][from + 1]} ${unit}`;
  if (from === to) return cell(from);
  return to === 0 ? `Last ${cells(1 - from)}` : from === 0 ? `Next ${cells(to + 1)}` : `From ${cell(from)} to ${cell(to)}`;
};
const counted = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? '' : 's'}`;
/** The tail a paste or fill adds for the cells it refused, the first reason naming why. */
const refused = (cells: readonly { readonly message: string }[]): string => (cells.length ? `, ${cells.length} rejected: ${cells[0]?.message}` : '');

const SHARES: Readonly<Record<PivotShow, string>> = { 'percent-of-total': '% of total', 'percent-of-row': '% of row', 'percent-of-column': '% of column', 'running-total-down': 'running total down', 'running-total-across': 'running total across' };

export const DEFAULT_MESSAGES: Required<GridMessages> = {
  selectColumn: 'Select',
  selectAll: 'Select all rows',
  selectRow: 'Select row',
  toggleRow: (collapsed) => (collapsed ? 'Expand' : 'Collapse'),
  total: 'Total',
  sheet: 'Sheet1',
  aggregate: (fn) => fn,
  groupRow: (label) => label,
  groupTotal: (group) => `${group} total`,
  staleAggregates: 'not yet updated for unsaved edits',
  loading: 'Loading…',
  loadError: (message) => `Rows did not load: ${message}`,
  retry: 'Retry',
  checking: 'Checking…',
  notNumber: (text) => `"${text}" is not a number`,
  notDate: (text) => `"${text}" is not a YYYY-MM-DD date`,
  notDateTime: (text) => `"${text}" is not a date or a date and time`,
  notDuration: (text) => `"${text}" is not a length`,
  notOption: (text) => `"${text}" is not one of the choices`,
  writeFailed: (error) => (error instanceof Error ? error.message : String(error)),
  incomplete: 'Enter a complete value',
  editDiscarded: (header) => `Edit of ${header} discarded: the cell is no longer shown`,
  editRefused: (header) => `Edit of ${header} discarded: the cell can no longer be changed`,
  cellChanged: (header, value) => `${header} changed to ${value || 'empty'}`,
  changedElsewhere: (header, value) => `${header} changed elsewhere to ${value || 'empty'}; your edit replaces it when you commit`,
  changedWhileChecking: (header, value) => `${header} changed elsewhere to ${value || 'empty'} while it was checked; it was left as it is`,
  rowEditing: (name, cells) => `Editing ${name}, ${counted(cells, 'cell')}. Tab goes through them, Enter saves, Escape cancels.`,
  rowInvalid: (cells) => `Row not saved. ${cells.map((c) => `${c.header}: ${c.message}`).join('. ')}`,
  rowSaved: (cells) => (cells ? `Saved ${counted(cells, 'cell')}` : 'Nothing changed'),
  rowCancelled: 'Row edit cancelled',
  saveRow: 'Save row',
  cancelRow: 'Cancel row edit',
  noneSelected: 'No cells selected',
  rangeSelected: (rows, cols) => `${counted(rows, 'row')} by ${counted(cols, 'column')} selected`,
  rangesSelected: (ranges, cells) => `${counted(ranges, 'range')}, ${counted(cells, 'cell')} selected`,
  rowsSelected: (rows) => `${counted(rows, 'row')} selected`,
  selectionSummary: ({ cells, numbers, sum, average, min, max }, show) =>
    numbers ? `Count ${numbers}${numbers < cells ? ` of ${counted(cells, 'cell')}` : ''} · Sum ${show(sum)} · Average ${show(average!)} · Min ${show(min!)} · Max ${show(max!)}` : `${counted(cells, 'cell')}, no numbers`,
  allSelected: (except) => (except ? `All rows selected except ${counted(except, 'row')}` : 'All rows selected'),
  filled: (cells, rejected = []) => `Filled ${counted(cells, 'cell')}${refused(rejected)}`,
  cleared: (cells, rejected = []) => `Cleared ${counted(cells, 'cell')}${refused(rejected)}`,
  fillMode: (rows, cols, rtl) =>
    `Fill mode from ${counted(rows, 'row')} by ${counted(cols, 'column')}. Shift with ArrowDown or Arrow${rtl ? 'Left' : 'Right'} extends the fill, Shift with ArrowUp or Arrow${rtl ? 'Right' : 'Left'} shrinks it, Enter fills, Escape cancels.`,
  fillTarget: (count, down, rtl) => (count ? `Fill ${counted(count, down ? 'row' : 'column')} ${down ? 'down' : rtl ? 'left' : 'right'}` : 'Nothing to fill'),
  fillCancelled: 'Fill cancelled',
  pasteNeedsRange: 'Paste needs one rectangular range',
  pasted: (written, rejected, cutRows, cutCols) => {
    const cut = [...(cutRows ? [counted(cutRows, 'row')] : []), ...(cutCols ? [counted(cutCols, 'column')] : [])];
    return `Pasted ${counted(written, 'cell')}${refused(rejected)}${cut.length ? `; ${cut.join(' and ')} did not fit and ${cutRows + cutCols === 1 ? 'was' : 'were'} left out` : ''}`;
  },
  copyNeedsShape: 'Cannot copy these ranges together: they must share their rows or their columns',
  copied: (rows, cols) => `Copied ${counted(rows, 'row')} by ${counted(cols, 'column')}`,
  cut: (cells, rejected = []) => `Cut ${counted(cells, 'cell')}${refused(rejected)}`,
  history: (kind) => (kind === 'undo' ? 'Undone' : 'Redone'),
  cannotSort: (header) => `The server cannot sort by ${header}`,
  maxSort: (max) => `The server sorts by at most ${counted(max, 'column')}`,
  noServerFilter: 'No server filter',
  cannotFilter: (header) => `The server cannot filter by ${header}`,
  whereRefused: 'This filter was dropped: the rows are not filtered by it',
  rowsFound: (rows) => `${counted(rows, 'row')} found`,
  found: (found, header, text) => (found ? `Match ${found.at} of ${found.count}, ${header}, ${text || 'empty'}` : 'No matches'),
  cannotSearch: 'This grid cannot search',
  numberColumn: 'Row',
  moveColumn: 'Move',
  moveRow: (name) => `Move ${name}`,
  moveUp: 'Move up',
  moveDown: 'Move down',
  moveOut: 'Move out one level',
  moveIn: 'Move into the row above',
  rowsMoved: (rows, place, target) => `${counted(rows, 'row')} moved ${place} ${target}`,
  moveSorted: 'Rows cannot be moved while the grid is sorted. Clear the sort first.',
  moveGrouped: 'Rows cannot be moved while the grid is grouped. Ungroup the rows first.',
  moveRefused: 'The row cannot be moved there',
  detailColumn: 'Details',
  editValue: (header) => `Edit ${header}`,
  toggleDetail: (open, name) => `${open ? 'Show' : 'Hide'} details of ${name}`,
  detailOf: (name) => `Details of ${name}`,
  openNote: 'Open note',
  noteOn: (header) => `Note on ${header}`,
  editNote: 'Edit',
  deleteNote: 'Delete',
  saveNote: 'Save',
  cancelNote: 'Cancel',
  sortPriority: (header, priority) => `${header}, sort priority ${priority}`,
  columnMenu: (header) => `${header} column menu`,
  groupByColumn: 'Group by this column',
  groupByUnit: (unit) => `Group by ${unit}`,
  ungroup: 'Ungroup',
  rowsGrouped: (headers) => (headers.length ? `Grouped by ${headers.join(', ')}` : 'Not grouped'),
  sortAscending: 'Sort ascending',
  sortDescending: 'Sort descending',
  unsort: 'Unsort',
  pinLeft: 'Pin to left',
  pinRight: 'Pin to right',
  unpin: 'Unpin',
  moveLeft: 'Move left',
  moveRight: 'Move right',
  autosize: 'Autosize',
  resizeWithKeyboard: 'Resize with keyboard',
  hideColumn: 'Hide column',
  manageColumns: 'Manage columns',
  columns: 'Columns',
  filterValues: (header) => `${header} filter values`,
  findValues: (header) => `Search ${header} values`,
  findPlaceholder: 'Search',
  selectValues: (found) => (found ? 'Select all found' : 'Select all'),
  valuesFound: (count) => (count ? `${counted(count, 'value')} found` : 'No values found'),
  empty: '(empty)',
  filterOperator: (header) => `${header} filter operator`,
  operator: (op) => OPS[op],
  compareNumber: (op) => COMPARES[op],
  numberRange: 'Between',
  isBlank: 'Is empty',
  isNotBlank: 'Is not empty',
  relativeDates: relativeText,
  filterCondition: 'Filter by condition',
  filter: (header) => `${header} filter`,
  filterPlaceholder: 'Filter',
  minimum: (header) => `${header} minimum`,
  maximum: (header) => `${header} maximum`,
  from: (header) => `${header} from`,
  to: (header) => `${header} to`,
  dateRange: 'Between',
  noDate: 'No date',
  hasDate: 'Has date',
  clearFilter: (header) => `Clear ${header} filter`,
  setFilter: (count) => (count === null ? 'All' : `${count} selected`),
  setFilterName: (header, summary) => `${header} filter: ${summary}`,
  pivotWeek: (day) => `Week of ${day}`,
  pivotQuarter: (quarter, year) => `Q${quarter} ${year}`,
  pivotRange: (first, last) => `${first} to ${last}`,
  pivotOutside: '(outside)',
  pivotUnreadable: '(unreadable)',
  pivotRowHeader: (headers) => headers.join(' / '),
  pivotCountUnique: 'distinct',
  pivotShare: (show) => SHARES[show],
  pivotTooLarge: (maxCells) => `Pivot has more than ${maxCells} cells. Narrow the filter or choose a larger date unit.`,
  pivotPartialData: 'Pivot needs every record, and only some are loaded. The server does not compute this pivot.',
  pivotFailed: (error) => `Pivot did not load: ${error instanceof Error ? error.message : String(error)}`,
  pivotStale: 'Pivot does not include changes made after the server computed it.',
};

/** A pivot panel area: the grid's columns, and the pivot's row levels, column levels, and values. */
export type PivotPanelZone = 'fields' | 'rows' | 'columns' | 'values';

/**
 * Replaceable texts of the pivot panel (`createPivotPanel`), English by default. `item` is a column header, `zone` an
 * area's `zone` text, and `position` and `count` the item's 1-based place in that area and the area's length.
 */
export interface PivotPanelMessages {
  /** Name of the panel. */
  readonly panel: string;
  /** Title of an area. */
  zone(zone: PivotPanelZone): string;
  /** Name of an area's toolbar. */
  toolbar(zone: string): string;
  readonly moveUp: string;
  readonly moveDown: string;
  readonly settings: string;
  readonly remove: string;
  /** Name of an item's settings dialog. */
  settingsOf(item: string): string;
  addTo(zone: string): string;
  moveTo(zone: string): string;
  /** Label of a date level's unit choice. */
  readonly groupBy: string;
  unit(unit: BucketUnit): string;
  /** Label of a value's aggregate choice. */
  readonly summarizeBy: string;
  aggregate(fn: AggregateFn | 'countUnique'): string;
  /** The choice of the column's own `aggregate` function. */
  readonly ownAggregate?: string;
  /** Label of the choice of what a value shows as, and its options: the aggregate itself, a share, or a running total. */
  readonly showAs?: string;
  share?(show: PivotShow | 'value'): string;
  shownAs?(item: string, share: string): string;
  /** An item's text in Rows or Columns: a date level by its unit, or by the column's `ranges`. */
  dateLevel(item: string, unit: string): string;
  rangesLevel(item: string): string;
  /** An item's text in Values. */
  value(item: string, fn: string): string;
  /** Labels of the date filter inputs in the settings dialog. */
  from(item: string): string;
  to(item: string): string;
  /** The choice of a date filter that moves with the day, which the dialog shows in place of the dates while one is set. */
  relativeDates?: NonNullable<GridMessages['relativeDates']>;
  filterOperator?: GridMessages['filterOperator'];
  readonly dateRange?: string;
  added(item: string, zone: string, position: number, count: number): string;
  moved(item: string, zone: string, position: number, count: number): string;
  reordered(item: string, up: boolean, position: number, count: number): string;
  removed(item: string, zone: string): string;
  grouped(item: string, unit: string): string;
  summarized(item: string, fn: string): string;
}

const ZONES: Readonly<Record<PivotPanelZone, string>> = { fields: 'Fields', rows: 'Rows', columns: 'Columns', values: 'Values' };
const UNITS: Readonly<Record<BucketUnit, string>> = { day: 'Day', week: 'Week', month: 'Month', quarter: 'Quarter', year: 'Year' };
const AGGREGATES: Readonly<Record<AggregateFn | 'countUnique', string>> = { sum: 'Sum', avg: 'Average', min: 'Min', max: 'Max', count: 'Count', countUnique: 'Distinct count' };

export const DEFAULT_PIVOT_PANEL_MESSAGES: Required<PivotPanelMessages> = {
  panel: 'Pivot settings',
  zone: (zone) => ZONES[zone],
  toolbar: (zone) => `${zone} actions`,
  moveUp: 'Move up',
  moveDown: 'Move down',
  settings: 'Settings',
  remove: 'Remove',
  settingsOf: (item) => `${item} settings`,
  addTo: (zone) => `Add to ${zone}`,
  moveTo: (zone) => `Move to ${zone}`,
  groupBy: 'Group by',
  unit: (unit) => UNITS[unit],
  summarizeBy: 'Summarize by',
  aggregate: (fn) => AGGREGATES[fn],
  ownAggregate: 'Own formula',
  showAs: 'Show as',
  share: (show) => (show === 'value' ? 'Value' : SHARES[show]),
  shownAs: (item, share) => `${item} shown as ${share}.`,
  dateLevel: (item, unit) => `${item} by ${unit}`,
  rangesLevel: (item) => `${item} by range`,
  value: (item, fn) => `${item} ${fn}`,
  from: (item) => `${item} from`,
  to: (item) => `${item} to`,
  relativeDates: relativeText,
  filterOperator: DEFAULT_MESSAGES.filterOperator,
  dateRange: DEFAULT_MESSAGES.dateRange,
  added: (item, zone, position, count) => `${item} added to ${zone}, ${position} of ${count}.`,
  moved: (item, zone, position, count) => `${item} moved to ${zone}, ${position} of ${count}.`,
  reordered: (item, up, position, count) => `${item} moved ${up ? 'up' : 'down'}, ${position} of ${count}.`,
  removed: (item, zone) => `${item} removed from ${zone}.`,
  grouped: (item, unit) => `${item} grouped by ${unit}.`,
  summarized: (item, fn) => `${item} summarized by ${fn}.`,
};

/**
 * Replaceable texts of the filter panel (`createFilterPanel`), English by default. `position` and `count` are a
 * condition's 1-based place in its group and the group's length.
 */
/**
 * The panel's text. The value editors inside a condition are the grid's own, so their keys are the grid's too and
 * their defaults are `DEFAULT_MESSAGES`, which is why `DEFAULT_FILTER_PANEL_MESSAGES` holds only the rest: a grid
 * bundle without the panel then carries none of this.
 */
export interface FilterPanelMessages extends Pick<GridMessages, 'clearFilter' | 'compareNumber' | 'dateRange' | 'filter' | 'filterOperator' | 'filterPlaceholder' | 'from' | 'hasDate' | 'isBlank' | 'isNotBlank' | 'maximum' | 'minimum' | 'noDate' | 'numberRange' | 'operator' | 'relativeDates' | 'setFilter' | 'setFilterName' | 'to'> {
  /** Name of the panel. */
  readonly panel: string;
  /** Name of a group: its join, and its 1-based depth, 1 for the outermost. */
  group(join: 'and' | 'or', depth: number): string;
  /** Label of a group's join choice, and the name of each join. */
  readonly match: string;
  join(join: 'and' | 'or'): string;
  /** Name of one condition in its group. */
  condition(position: number, count: number): string;
  /** Label of a condition's column choice. */
  readonly column: string;
  /** Label of a condition's negation choice, and the name of each side. */
  readonly compare: string;
  readonly is: string;
  readonly isNot: string;
  /** Label of a set column's value choice. */
  values(header: string): string;
  readonly addCondition: string;
  readonly addGroup: string;
  readonly removeCondition: string;
  readonly removeGroup: string;
  /** Announced after each change. */
  added(item: string, position: number, count: number): string;
  removed(item: string): string;
  joined(join: string): string;
  /** With `apply`: the button that gives the grid the conditions as they stand, and what is announced after it. */
  readonly apply?: string;
  readonly applied?: string;
  /** Shown in place of the conditions when no column can be filtered this way. */
  readonly noColumns: string;
  /** Shown beside a condition's column header when the panel cannot offer that column, so the condition stands as it is. */
  readonly notEditable: string;
}

const JOINS: Readonly<Record<'and' | 'or', string>> = { and: 'all', or: 'any' };

export const DEFAULT_FILTER_PANEL_MESSAGES: Required<Omit<FilterPanelMessages, keyof GridMessages>> = {
  panel: 'Filter',
  group: (join, depth) => (depth === 1 ? `Match ${JOINS[join]}` : `Match ${JOINS[join]}, group at level ${depth}`),
  match: 'Match',
  join: (join) => JOINS[join],
  condition: (position, count) => `Condition ${position} of ${count}`,
  column: 'Column',
  compare: 'Compare',
  is: 'is',
  isNot: 'is not',
  values: (header) => `${header} values`,
  addCondition: 'Add condition',
  addGroup: 'Add group',
  removeCondition: 'Remove condition',
  removeGroup: 'Remove group',
  added: (item, position, count) => `${item} added, ${position} of ${count}.`,
  removed: (item) => `${item} removed.`,
  joined: (join) => `Match ${join}.`,
  apply: 'Apply',
  applied: 'Filter applied.',
  noColumns: 'No column can be filtered this way',
  notEditable: 'cannot be edited here',
};

/**
 * Replaceable texts of the column panel (`createColumnPanel`), English by default. `column` is a column's header. The
 * words the grid's column menu has for the same acts are the grid's, so `DEFAULT_COLUMN_PANEL_MESSAGES` holds the rest.
 */
export interface ColumnPanelMessages extends Pick<GridMessages, 'columns' | 'moveDown' | 'moveUp' | 'pinLeft' | 'pinRight'> {
  /** Name and placeholder of the search field. */
  readonly findColumn: string;
  /** How many columns the search finds, announced, and shown in place of the list for 0. */
  columnsFound(count: number): string;
  /** Name of the buttons that move and pin the chosen column. */
  placeOf(column: string): string;
  /** Beside the name of a pinned column: the side of the screen it stays on. */
  pinnedSide(side: 'left' | 'right'): string;
  readonly showAllColumns: string;
  /** The button that brings back the first order, sides, widths, and hidden columns. */
  readonly resetColumns: string;
  /** Announced after each change. `position` is the 1-based place in the list of `count` columns. */
  columnShown(column: string): string;
  columnHidden(column: string): string;
  columnMoved(column: string, up: boolean, position: number, count: number): string;
  /** `side` is null for a column that is pinned no more. */
  columnPinned(column: string, side: 'left' | 'right' | null): string;
  readonly allColumnsShown: string;
  readonly columnsReset: string;
  /** Announced in place of hiding the only column that shows. */
  lastColumn(column: string): string;
}

export const DEFAULT_COLUMN_PANEL_MESSAGES: Required<Omit<ColumnPanelMessages, keyof GridMessages>> = {
  findColumn: 'Find a column',
  columnsFound: (count) => (count === 0 ? 'No column found' : `${counted(count, 'column')} found`),
  placeOf: (column) => `Place of ${column}`,
  pinnedSide: (side) => `Pinned ${side}`,
  showAllColumns: 'Show all',
  resetColumns: 'Reset',
  columnShown: (column) => `${column} shown.`,
  columnHidden: (column) => `${column} hidden.`,
  columnMoved: (column, up, position, count) => `${column} moved ${up ? 'up' : 'down'}, ${position} of ${count}.`,
  columnPinned: (column, side) => (side ? `${column} pinned to the ${side}.` : `${column} unpinned.`),
  allColumnsShown: 'All columns shown.',
  columnsReset: 'Columns reset.',
  lastColumn: (column) => `${column} stays: one column has to show.`,
};

/**
 * Replaceable texts of calculated columns (`gridCalculated`), English by default. Give them in the grid's `messages`,
 * and in the pivot panel's for a calculated value.
 */
export interface CalculatedMessages {
  /** Items of a column's menu. */
  readonly addCalculated: string;
  readonly editCalculated: string;
  readonly removeCalculated: string;
  /** The button of the pivot panel, and the name of the list of values above it. */
  readonly addCalculatedValue: string;
  readonly calculatedValues: string;
  /** The description of a calculated column's header, with its formula. */
  calculatedColumn(formula: string): string;
  /** Labels of the dialog's fields, and the names of its choices of a total that are no aggregate. */
  readonly formulaName: string;
  readonly formula: string;
  readonly formulaTotal: string;
  readonly noTotal: string;
  readonly fromTotals: string;
  /** Name of the list of columns and functions under the formula. */
  readonly suggestions: string;
  readonly saveFormula: string;
  readonly cancelFormula: string;
  readonly deleteFormula: string;
  /** Under a formula without an error: its value in the first row, or that it can be saved when there is no row. */
  firstRow(value: string): string;
  readonly formulaComplete: string;
  /** Under a formula with an error. `from` counts from 0. */
  formulaError(error: FormulaError): string;
  /** In place of a value: a column that is gone, with its id, a circle of columns, or a wrong kind of value. */
  formulaFault(fault: 'column' | 'cycle' | 'value', column?: string): string;
  /** Announced after a change. */
  calculatedSaved(name: string): string;
  calculatedRemoved(name: string): string;
}

const ERRORS: Readonly<Record<FormulaError['kind'], (text: string) => string>> = {
  empty: () => 'Write a formula, such as [Price] * 2',
  syntax: (text) => (text ? `"${text}" does not belong here` : 'The formula is not finished'),
  column: (text) => `There is no column ${text}`,
  function: (text) => `There is no function "${text}"`,
  arguments: (text) => `${text} has too few or too many values`,
  cycle: (text) => `${text} is made of this column`,
  total: (text) => `"${text}" works only in a pivot`,
  single: (text) => `${text} needs an aggregate, as in sum(${text})`,
  size: () => 'The formula is too long',
};

export const DEFAULT_CALCULATED_MESSAGES: CalculatedMessages = {
  addCalculated: 'Add calculated column',
  editCalculated: 'Edit formula',
  removeCalculated: 'Remove calculated column',
  addCalculatedValue: 'Add calculated value',
  calculatedValues: 'Calculated values',
  calculatedColumn: (formula) => `Calculated: ${formula}`,
  formulaName: 'Name',
  formula: 'Formula',
  formulaTotal: 'Total',
  noTotal: 'None',
  fromTotals: 'Formula of the totals',
  suggestions: 'Columns and functions',
  saveFormula: 'Save',
  cancelFormula: 'Cancel',
  deleteFormula: 'Remove',
  firstRow: (value) => `First row: ${value}`,
  formulaComplete: 'The formula is complete',
  formulaError: ({ kind, from, text }) => `${ERRORS[kind](text)} (character ${from + 1})`,
  formulaFault: (fault, column) => (fault === 'column' ? `No column "${column}"` : fault === 'cycle' ? 'Made of itself' : 'Wrong kind of value'),
  calculatedSaved: (name) => `${name} saved.`,
  calculatedRemoved: (name) => `${name} removed.`,
};

/** The texts of header bands a user collapses and moves (`gridBands`), English by default. They go in the grid's `messages`. */
export interface BandMessages {
  /** Name of a band's menu and of its button. */
  bandMenu(name: string): string;
  /** Announced after a band opens or collapses. `columns` of its columns show now. */
  bandToggled(name: string, collapsed: boolean, columns: number): string;
  /** Announced after a move. `target` is the name of the band or the column it went before or after. */
  bandMoved(name: string, place: 'before' | 'after', target: string): string;
  /**
   * Announced when a band stays: it would leave the band it is in, `parent`, or its pinned side, or no column is left
   * that way.
   */
  bandNotMoved(name: string, why: 'parent' | 'pinned' | 'end', parent: string): string;
}

export const DEFAULT_BAND_MESSAGES: BandMessages = {
  bandMenu: (name) => `${name} band menu`,
  bandToggled: (name, collapsed, columns) => `${name} ${collapsed ? 'collapsed' : 'expanded'}, ${counted(columns, 'column')} shown`,
  bandMoved: (name, place, target) => `${name} moved ${place} ${target}`,
  bandNotMoved: (name, why, parent) => (why === 'parent' ? `${name} cannot leave ${parent}` : why === 'pinned' ? `${name} cannot leave its pinned side` : `${name} has no column to pass on that side`),
};

/** The texts of pivot levels that show a part of their members (`gridPivotTop`), English by default. They go in the grid's `messages`. */
export interface PivotTopMessages {
  /** The member that stands for those left out. */
  readonly pivotOthers: string;
  /** The header of a level that shows `count` members, the largest or the smallest by the value `by`. */
  pivotKept(header: string, count: number, pick: 'largest' | 'smallest', by: string): string;
  /** In place of `total` where no member stands for those left out: the total counts all of them, none, or some. */
  pivotTotal(counted: 'all' | 'none' | 'some'): string;
}

export const DEFAULT_PIVOT_TOP_MESSAGES: PivotTopMessages = {
  pivotOthers: 'Others',
  pivotKept: (header, count, pick, by) => `${header} (${count} ${pick} by ${by})`,
  pivotTotal: (counted) => `Total (${counted === 'all' ? 'others included' : counted === 'none' ? 'others left out' : 'some others left out'})`,
};

/** The texts of the pivot panel's `topMembers`, English by default. They go in the panel's `messages`. */
export interface PivotTopPanelMessages {
  /** Labels of the choices in a level's settings. */
  readonly topMembers: string;
  readonly topCount: string;
  readonly topBy: string;
  readonly topOthers: string;
  /** Which members a level shows. */
  topPick(pick: 'all' | 'largest' | 'smallest'): string;
  /** What becomes of the other members. */
  topRest(others: 'group' | 'hide' | 'drop'): string;
  /** A level that shows a part of its members, in Rows and Columns. */
  topLevel(level: string, count: number, pick: 'largest' | 'smallest'): string;
  /** Announced after a change. `count` is null when all members show. */
  topSet(field: string, count: number | null, pick: 'largest' | 'smallest', by: string, others: 'group' | 'hide' | 'drop'): string;
}

const REST = { group: 'In one member, Others', hide: 'Hidden, counted in totals', drop: 'Left out of the totals too' } as const;

export const DEFAULT_PIVOT_TOP_PANEL_MESSAGES: PivotTopPanelMessages = {
  topMembers: 'Show members',
  topCount: 'How many',
  topBy: 'Ranked by',
  topOthers: 'Other members',
  topPick: (pick) => ({ all: 'All', largest: 'Largest', smallest: 'Smallest' })[pick],
  topRest: (others) => REST[others],
  topLevel: (level, count, pick) => `${level}, ${count} ${pick}`,
  topSet: (field, count, pick, by, others) => (count === null ? `${field} shows all members.` : `${field} shows the ${count} ${pick} by ${by}. Other members: ${REST[others].toLowerCase()}.`),
};

/** The texts of formatting rules (`gridFormatRules`), English by default. They go in the grid's `messages`. A cell says them to a screen reader. */
export interface FormatMessages {
  /** What a rule of two bounds looks for, null for one that is open. */
  formatRange(from: string | null, to: string | null): string;
  formatRank(count: number, pick: 'largest' | 'smallest'): string;
  formatAverage(side: 'over' | 'under'): string;
  /** A rule that places every number between the smallest and the largest, and one that draws a bar for it, in the list of rules. */
  readonly formatScale: string;
  readonly formatBar: string;
  /** What a marked cell means. */
  formatTone(tone: FormatTone): string;
  /** A marked cell: what it means, null for a color of the app's own, and what the rule looks for. */
  formatCell(tone: string | null, rule: string): string;
  /** A cell on a scale: how far from the smallest number, 0, to the largest, 100. */
  formatPlace(percent: number): string;
  /** A cell with a bar: its number as a share of the largest. */
  formatShare(percent: number): string;
}

const TONES: Record<FormatTone, string> = { danger: 'Critical', warning: 'Warning', success: 'Good', info: 'Notable', neutral: 'Neutral' };

export const DEFAULT_FORMAT_MESSAGES: FormatMessages = {
  formatRange: (from, to) => (from === null ? `up to ${to}` : to === null ? `from ${from}` : `from ${from} to ${to}`),
  formatRank: (count, pick) => (count === 1 ? `the ${pick}` : `one of the ${count} ${pick}`),
  formatAverage: (side) => `${side} the average`,
  formatScale: 'Shade by value',
  formatBar: 'Length by value',
  formatTone: (tone) => TONES[tone],
  formatCell: (tone, rule) => (tone === null ? rule : `${tone}: ${rule}`),
  formatPlace: (percent) => `${percent}% of the way from the smallest to the largest`,
  formatShare: (percent) => `${percent}% of the largest`,
};

/** The texts of the dialog for a column's formatting rules (`formatRulesDialog`), English by default. They go in the grid's `messages`. */
export interface FormatDialogMessages {
  /** The item of a column's menu, and the dialog's name. */
  readonly formatRules: string;
  formatRulesOf(header: string): string;
  readonly formatNoRules: string;
  /** The form for a new rule, and its fields. */
  readonly formatNewRule: string;
  readonly formatKind: string;
  formatKindName(kind: 'match' | 'largest' | 'smallest' | 'over' | 'under' | 'scale' | 'bar'): string;
  readonly formatCount: string;
  readonly formatMeaning: string;
  /** The choices of a scale: what its numbers mean at an end and halfway. */
  formatMeaningAt(place: 'smallest' | 'middle' | 'largest'): string;
  /** No color at that place of a scale: the table's background. */
  readonly formatNoTone: string;
  /** The choice of a scale without a color halfway. */
  readonly formatNoMiddle: string;
  readonly formatName: string;
  readonly formatAdd: string;
  readonly formatDone: string;
  /** The buttons of a rule in the list. */
  formatAct(act: 'earlier' | 'later' | 'delete', rule: string): string;
  /** Announced after a change: where the rule stands now, from 1, and how many there are. */
  formatSaid(act: 'added' | 'moved' | 'deleted', rule: string, position: number, count: number): string;
  /** Why a new rule is not added: no value to look for, a count out of range, or `max` rules already. */
  formatRefused(why: 'value' | 'count' | 'many', max: number): string;
}

const KINDS = { match: 'Condition', largest: 'Largest numbers', smallest: 'Smallest numbers', over: 'Over the average', under: 'Under the average', scale: 'Shade by value', bar: 'Length by value' } as const;

export const DEFAULT_FORMAT_DIALOG_MESSAGES: FormatDialogMessages = {
  formatRules: 'Formatting rules',
  formatRulesOf: (header) => `Formatting rules of ${header}`,
  formatNoRules: 'No rules',
  formatNewRule: 'New rule',
  formatKind: 'Cells',
  formatKindName: (kind) => KINDS[kind],
  formatCount: 'How many',
  formatMeaning: 'Meaning',
  formatMeaningAt: (place) => `Meaning of the ${place}`,
  formatNoTone: 'None',
  formatNoMiddle: 'No middle',
  formatName: 'Name (optional)',
  formatAdd: 'Add rule',
  formatDone: 'Done',
  formatAct: (act, rule) => (act === 'delete' ? `Delete rule: ${rule}` : `Apply ${act}: ${rule}`),
  formatSaid: (act, rule, position, count) => (act === 'deleted' ? `Rule deleted: ${rule}. ${counted(count, 'rule')}.` : `Rule ${act}: ${rule}. Rule ${position} of ${count}.`),
  formatRefused: (why, max) => (why === 'value' ? 'Enter a value to look for.' : why === 'count' ? `Enter a number from 1 to ${max}.` : `A table takes at most ${max} rules.`),
};

/** One of the parts of a view that `readView` takes. */
export type ViewPart = 'sort' | 'filters' | 'where' | 'group' | 'columns' | 'formatRules';
/**
 * Why a part of an answer was left out: it is not of the shape asked for, names no column there is, asks a column for
 * what it does not do, asks the server for it, names a value the column does not have, or is one more than there may be.
 */
export type ViewRefusalReason = 'shape' | 'column' | 'cannot' | 'server' | 'value' | 'many';

/** What `describeView` and `readView` say, English by default. They go in `messages` beside those of the grid. */
export interface ViewMessages {
  /** What a column is filtered by now, null for nothing any more. */
  viewFilter(column: string, filter: string | null): string;
  /** The conditions beside the column filters, null for none any more. */
  viewConditions(conditions: string | null): string;
  /** One of the conditions. `not` turns it around. */
  viewCondition(column: string, filter: string, not: boolean): string;
  /** Conditions of which all, or any one, have to hold. */
  viewJoined(kind: 'and' | 'or', conditions: readonly string[]): string;
  /** The columns the rows are sorted by, the first of them first. Empty for none any more. */
  viewSorted(columns: readonly { readonly column: string; readonly dir: 'asc' | 'desc' }[]): string;
  /** The columns the rows are grouped by, the outermost first. Empty for none any more. */
  viewGrouped(columns: readonly { readonly column: string; readonly unit?: BucketUnit }[]): string;
  viewColumns(act: 'hidden' | 'shown', columns: readonly string[]): string;
  viewRule(act: 'added' | 'removed', column: string, rule: string): string;
  /** Formatting rules that stand in another order, columns moved, pinned or resized, and columns made of others. */
  viewOther(what: 'rules' | 'layout' | 'calculated'): string;
  /** A part that was left out. `column` is the header, or what the answer called it. `answer` is the whole of it. */
  viewRefused(part: ViewPart | 'answer', why: ViewRefusalReason, column: string | null): string;
}

const PARTS: Record<ViewPart | 'answer', string> = { answer: 'the answer', sort: 'sorting', filters: 'filter', where: 'conditions', group: 'grouping', columns: 'columns', formatRules: 'formatting rule' };
const ACTS: Record<ViewPart | 'answer', string> = { answer: 'show', sort: 'sort by', filters: 'filter', where: 'filter', group: 'group by', columns: 'hide', formatRules: 'format' };
const DONE: Record<ViewPart | 'answer', string> = { answer: 'shown', sort: 'sorted by', filters: 'filtered', where: 'filtered', group: 'grouped by', columns: 'hidden', formatRules: 'formatted' };

export const DEFAULT_VIEW_MESSAGES: ViewMessages = {
  viewFilter: (column, filter) => (filter === null ? `${column}: no filter` : `${column}: ${filter}`),
  viewConditions: (conditions) => (conditions === null ? 'No conditions' : `Conditions: ${conditions}`),
  viewCondition: (column, filter, not) => (not ? `not (${column}: ${filter})` : `${column}: ${filter}`),
  viewJoined: (kind, conditions) => (conditions.length === 1 ? conditions[0]! : `(${conditions.join(` ${kind} `)})`),
  viewSorted: (columns) => (columns.length ? `Sorted by ${columns.map(({ column, dir }) => `${column} ${dir === 'asc' ? 'ascending' : 'descending'}`).join(', then ')}` : 'Not sorted'),
  viewGrouped: (columns) => (columns.length ? `Grouped by ${columns.map(({ column, unit }) => (unit ? `${column} by ${unit}` : column)).join(', then ')}` : 'Not grouped'),
  viewColumns: (act, columns) => `${act === 'hidden' ? 'Hidden' : 'Shown'}: ${columns.join(', ')}`,
  viewRule: (act, column, rule) => `${act === 'added' ? 'Formatting rule' : 'Formatting rule deleted'}: ${column}, ${rule}`,
  viewOther: (what) => ({ rules: 'Formatting rules in another order', layout: 'Columns moved, pinned, or resized', calculated: 'Calculated columns changed' })[what],
  viewRefused(part, why, column) {
    if (why === 'column') return `There is no column "${column ?? ''}"`;
    if (why === 'value') return `${column ?? ''} has no such value`;
    if (why === 'many') return `Too many at once: ${PARTS[part]}`;
    if (why === 'shape' || column === null) return `Not understood: ${PARTS[part]}`;
    return why === 'server' ? `The server cannot ${ACTS[part]} ${column} that way` : `${column} cannot be ${DONE[part]} that way`;
  },
};
