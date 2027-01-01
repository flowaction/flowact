/**
 * The grid as a `@flowact/export` sheet: the header row, the derived rows in display order with their outline
 * levels, and the summary row, over the visible columns. Name cells (headers, group rows, the total label) carry the
 * text the grid shows, `messages.groupRow` included; value cells carry the stored value, and the summary row each
 * aggregate as a typed value, or as a duration column's text where its cells carry text.
 */
import type { AggregateFn, DerivedRows, GroupLevel, Id, Row, Scalar } from '@flowact/data';
import { currencyFormat, dateSerial, type Cell, type CellStyle, type CellValue, type ListValidation, type MergeRange, type NumberFormat, type Row as SheetRow, type Sheet, type SheetNote } from '@flowact/export';
import type { AllRows } from './all-rows.ts';
import { bandsOf, type Column, type ColumnSetting } from './columns.ts';
import type { FormatPart } from './format-rules.ts';
import type { Layout, PlainGrid } from './grid.ts';
import { DEFAULT_MESSAGES, type GridMessages } from './messages.ts';
import type { GroupTotals } from './rows.ts';
import type { FormattedLine, SheetFormatRules, WriteFormatRules } from './sheet-format-rules.ts';
import type { SheetFormulas, SheetLine, WriteFormulas } from './sheet-formulas.ts';
import { headsOf } from './span.ts';
import { STATE } from './state.ts';

/**
 * Which writer the sheet is for. Time cells differ: ISO 8601 text for CSV, date or date-time cells for XLSX. So do
 * `duration` cells: the column's text (`1d 4h`) for CSV, the minutes as a fraction of a 24-hour day under `[h]:mm` for XLSX.
 */
export type SheetFormat = 'csv' | 'xlsx';

/** A column of the sheet. */
export interface SheetColumn {
  /** Column id, of a visible or a hidden column. */
  readonly id: string;
  /** Header row text. The column's `header` when absent. */
  readonly header?: string;
  /** Number format of the column's value cells, which then hold the value without the column's `format` text. */
  readonly format?: NumberFormat;
  /** A number format code for those cells, in place of `format` (`CellStyle.formatCode`). */
  readonly formatCode?: string;
}

/** A record cell as the style callback sees it. */
export interface SheetCellContext<R> {
  readonly record: R;
  readonly column: string;
  /** The stored value, before any format. */
  readonly value: Scalar;
}

export interface SheetOptions<R> {
  /** Which writer the sheet is for. Default 'xlsx'. */
  readonly format?: SheetFormat;
  /** The columns to write, in this order. The visible columns in display order when absent; an empty list is a RangeError. */
  readonly columns?: readonly SheetColumn[];
  /** Style of each record cell, laid over the cell's own (a date-time cell's format, the column's `format`). */
  readonly style?: (cell: SheetCellContext<R>) => CellStyle | undefined;
  /**
   * Default true: a row above the header for each level of the columns' `headerBands`, each band of two or more
   * columns merged. False writes the header row alone, the shape code that reads the CSV back expects.
   */
  readonly bands?: boolean;
  /**
   * `'selected'` writes the selected records alone, in display order as a flat list: no group row, outline level or
   * summary row, whose totals are of every record. A selected record that a filter or a folded row hides is left out.
   * Every row when absent. The result of `loadAllRows` writes those rows, with every group and branch open: the way to
   * export a grid in range mode, which holds only the rows it showed.
   */
  readonly rows?: 'selected' | AllRows<R>;
  /** XLSX: filter buttons on the header row, over the rows down to the last before the summary row. With the summary row at the top it is among the rows a filter hides. */
  readonly autoFilter?: boolean;
  /**
   * XLSX: a column with `options` takes only those, picked from a list. The list has the text or value its cells have.
   * Left out are columns of dates and lengths and columns with `values`, whose cells hold something else.
   */
  readonly lists?: boolean;
  /**
   * XLSX: by column id, the currency of the column's numbers, such as `{ cost: 'EUR' }`. They are written as the grid's
   * `locale` writes that currency (`currencyFormat`), and the cells hold the number without the column's `format` text. A
   * `format` or `formatCode` of the column here goes first.
   */
  readonly currency?: Readonly<Record<string, string>>;
  /**
   * XLSX: `sheetFormulas()` writes the calculated columns as formulas over the cells of their row, with the value as the
   * result, so a changed cell counts in the spreadsheet too. A cell whose formula could give another value than the
   * grid's stays a value, and so do totals. Values alone when absent.
   */
  readonly formulas?: SheetFormulas;
  /**
   * XLSX: `sheetFormatRules` takes the looks of `GridOptions.formatRules` along, of a pivot too: as conditional formats
   * where the spreadsheet has the same rule, else as the fill the cells have now. No looks when absent.
   */
  readonly formatRules?: SheetFormatRules;
}

export const text = (v: Scalar): string => (v === null ? '' : String(v));
/** An aggregate with its function, as in `sum 42`, or alone when the app computes it; empty when there is no value to aggregate. */
export const aggText = <R>(col: Column<R>, v: number | null | undefined, name: (fn: AggregateFn) => string): string => (col.agg && v !== null && v !== undefined ? `${col.agg.fn ? `${name(col.agg.fn)} ` : ''}${(col.agg.screen ?? col.agg.show)(v)}` : '');

type GroupRow = Extract<Row, { kind: 'group' }>;
const valueText = <R>(row: GroupRow, levels: readonly GroupLevel<R>[] | undefined): string => levels?.[row.depth]?.label?.(row.value) ?? text(row.value);
/** A group row's text: its value, record count, and each aggregate, as in `North (12) · Cost sum 340`. */
export const groupLabel = <R>(row: GroupRow, levels: readonly GroupLevel<R>[] | undefined, cols: readonly Column<R>[], name: (fn: AggregateFn) => string): string =>
  withAggs(`${valueText(row, levels)} (${row.count})`, row, cols, name);
/** The text of the row after a group, as in `North total`, with the aggregates of `cols`. */
export const footLabel = <R>(row: GroupRow, levels: readonly GroupLevel<R>[] | undefined, cols: readonly Column<R>[], msgs: Pick<GridMessages, 'aggregate' | 'groupTotal'>): string =>
  withAggs((msgs.groupTotal ?? DEFAULT_MESSAGES.groupTotal)(valueText(row, levels)), row, cols, msgs.aggregate);

/** Whether a group row shows its aggregates: the one before a group gives them up to an open group's row after it. */
export const showsTotals = (row: GroupRow, mode: GroupTotals): boolean => mode !== 'footer' || row.footer === true || row.collapsed;

/** The display columns [from, to) that the name of a group row with totals covers: the columns before the next one with an aggregate, on the side its first data column is on. */
export function nameSpan<R>(cols: readonly Column<R>[], left: number, right: number): readonly [number, number] {
  const first = Math.max(0, cols.findIndex((c) => !/^fs-(?:number|select|move|detail)$/.test(c.id)));
  const side = first < left ? left : first < right ? right : cols.length;
  let to = first + 1;
  while (to < side && !cols[to]!.agg) to++;
  return [first < left ? 0 : first, to];
}

function withAggs<R>(label: string, row: GroupRow, cols: readonly Column<R>[], name: (fn: AggregateFn) => string): string {
  for (const col of cols) {
    const agg = aggText(col, row.aggregates[col.id], name);
    if (agg) label += ` · ${col.header} ${agg}`;
  }
  return label;
}

/** Wall time as the grid's time columns hold it (`T`) or show it (a space, seconds optional). */
const WALL = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d))?)?$/;
export const MAX_LEVEL = 7;
/** px per character of Excel's default font, to turn column widths into XLSX widths. */
export const PX_PER_CHAR = 7;

/** A date column's text as a cell. Text that is not a calendar date, or is outside Excel's years, stays text. */
export function dateCell(s: string, format: SheetFormat): Cell {
  const m = WALL.exec(s);
  if (!m) return s === '' ? null : s;
  const [, y = '', mo = '', d = '', h, mi = '', sec = '00'] = m;
  const day = { y: Number(y), m: Number(mo), d: Number(d) };
  let serial: number | null;
  try {
    serial = dateSerial(day);
  } catch {
    return s;
  }
  if (format === 'csv') return h === undefined ? `${y}-${mo}-${d}` : `${y}-${mo}-${d}T${h}:${mi}:${sec}`;
  if (serial === null) return s;
  if (h === undefined) return day;
  return { value: serial + (Number(h) * 3600 + Number(mi) * 60 + Number(sec)) / 86_400, style: { format: 'datetime' } };
}

const noted = (cell: Cell, note: SheetNote | undefined): Cell =>
  note ? { ...(cell !== null && typeof cell === 'object' && 'value' in cell ? cell : { value: cell }), note: { text: note.text, ...(note.author && { author: note.author }) } } : cell;

const styled = (cell: Cell, style: CellStyle): Cell =>
  cell !== null && typeof cell === 'object' && 'value' in cell ? { value: cell.value, style: { ...cell.style, ...style } } : { value: cell as CellValue, style };

export const bold = (cell: Cell): Cell => styled(cell, { bold: true });

export interface SheetView<R> {
  readonly name: string;
  /** Ids of the visible data columns in display order. */
  readonly shown: readonly string[];
  /** A data column with its setting, hidden ones included. */
  readonly column: (id: string) => readonly [Column<R>, ColumnSetting] | undefined;
  /** The columns as they stand on screen, which say what a cell covers (`colSpan`). Without them none covers another. */
  readonly layout?: Pick<Layout<R>, 'cols' | 'left' | 'right' | 'tree'>;
  readonly treeId: string | undefined;
  readonly derived: DerivedRows;
  /** False for no summary row: the server sent no totals. */
  readonly totals?: boolean;
  /** Of the grid, for `SheetOptions.currency`. */
  readonly locale?: string | undefined;
  /** The summary row stands above the rows, not after them. */
  readonly totalsOnTop?: boolean;
  readonly get: (id: Id) => R;
  /** Whether a record is selected. */
  readonly picked?: (id: Id) => boolean;
  /** The note of a record's cell (`GridOptions.notes`). */
  readonly note?: ((record: R, col: string) => SheetNote | undefined) | undefined;
  /** The query's group levels, above every grouped record. */
  readonly groupBy: readonly GroupLevel<R>[] | undefined;
  readonly groupTotals?: GroupTotals | undefined;
  /** Dresses the sheet by the grid's formatting rules. */
  readonly dress?: (sheet: Sheet, lines: readonly FormattedLine<R>[], cols: readonly Column<R>[]) => Sheet;
  readonly messages: Pick<GridMessages, 'total' | 'aggregate' | 'groupRow' | 'groupTotal'>;
}

interface Out<R> extends SheetColumn {
  readonly col: Column<R>;
  readonly setting: ColumnSetting;
}

const outColumns = <R>(view: SheetView<R>, columns: readonly SheetColumn[]): Out<R>[] =>
  columns.map((c) => {
    const found = view.column(c.id);
    if (!found) throw new RangeError(`gridSheet: no column ${JSON.stringify(c.id)}`);
    return { ...c, col: found[0], setting: found[1] };
  });

export function sheetOf<R>(view: SheetView<R>, format: SheetFormat, options: SheetOptions<R> = {}): Sheet {
  const { derived } = view;
  const screen = outColumns(view, view.shown.map((id) => ({ id })));
  if (options.columns?.length === 0) throw new RangeError('gridSheet: no columns');
  const out = options.columns ? outColumns(view, options.columns) : screen;
  const cols = out.map((o) => o.col);
  const tree = cols.findIndex((c) => c.id === view.treeId);
  const isDate = cols.map((c) => c.type === 'date');
  // A work duration counts work minutes, so 1d of an 8-hour day goes out as 8:00.
  const inDays = out.map((o) => format === 'xlsx' && o.col.basis !== undefined && (o.formatCode || (o.format ?? 'duration') === 'duration'));
  const days = (minutes: number): Cell => ({ value: minutes / 1440, style: { format: 'duration' } });
  const { style } = options;
  /** The number format the sheet gives the cells of each column, in place of the column's own text. */
  const looks = out.map((o): CellStyle | undefined => {
    if (o.formatCode) return { formatCode: o.formatCode };
    if (o.format) return { format: o.format };
    const currency = format === 'xlsx' && options.currency && Object.hasOwn(options.currency, o.id) ? options.currency[o.id] : undefined;
    return currency === undefined ? undefined : { formatCode: currencyFormat(currency, view.locale) };
  });
  const recordCell = (o: Out<R>, d: number, record: R): Cell => {
    const v = o.col.value(record);
    const cell = isDate[d] && typeof v === 'string' ? dateCell(v, format) : inDays[d] && typeof v === 'number' ? days(v) : !looks[d] && o.col.format ? o.col.format(v, record) : v;
    const shown = cell === '' ? null : cell;
    if (!looks[d] && !style) return shown;
    const s = { ...looks[d], ...style?.({ record, column: o.id, value: v }) };
    return Object.keys(s).length ? styled(shown, s) : shown;
  };
  const aggCell = (o: Out<R>, d: number, values: DerivedRows['totals']): Cell => {
    const { col } = o;
    const n = col.agg && values[col.id];
    if (!col.agg || n === null || n === undefined) return null;
    const cell = col.agg.fn === 'count' ? n : isDate[d] ? dateCell(col.agg.show(n), format) : inDays[d] ? days(n) : col.basis && !looks[d] ? col.agg.show(n) : n;
    // A count is no amount of money, nor of whatever a code of the app's writes.
    return looks[d] && (o.format || col.agg.fn !== 'count') ? styled(cell, looks[d]) : cell;
  };
  // Header bands, outermost first: the name in the band's first column, merged over the rest. None on a pinned side
  // here, where every column sits in line.
  const merges: MergeRange[] = [];
  /** The first column after those pinned at the start on screen. */
  const left = out.findIndex((o) => o.setting.pin !== 'start' || o.setting.hidden);
  const pinned = left === -1 ? out.length : left;
  const bands = options.bands === false ? [] : bandsOf(cols, 0, cols.length);
  const rows: SheetRow[] = bands.map((band, r) => {
    const cells: Cell[] = cols.map(() => null);
    for (const b of band) {
      cells[b.from] = bold(b.label);
      if (b.to - b.from > 1) merges.push({ row: r, col: b.from, rows: 1, cols: b.to - b.from });
    }
    return { cells };
  });
  rows.push(out.map((o) => bold(o.header ?? o.col.header)));
  const flat = options.rows === 'selected';
  const lay = view.layout;
  /** Where each column of the sheet stands on screen, -1 for a hidden one. */
  const spots = out.map((o) => lay?.cols.indexOf(o.col) ?? -1);
  const totals = !flat && view.totals !== false && cols.some((c) => c.agg) ? [out.map((o, d) => bold(!o.col.agg && d === tree ? view.messages.total : aggCell(o, d, derived.totals)))] : [];
  if (view.totalsOnTop) rows.push(...totals);
  const write = format === 'csv' ? undefined : (options.formulas as unknown as WriteFormulas | undefined);
  const lines: SheetLine<R>[] = [];
  /** The sheet row of the first line of the body. */
  const first = rows.length;
  for (const row of derived.rows) {
    if (flat && !(row.kind === 'record' && view.picked?.(row.id))) continue;
    if (row.kind === 'group') {
      // The first cell is the group's name, so only the first column's own aggregate stays in its text.
      const shown = !view.groupTotals || showsTotals(row, view.groupTotals);
      const own = shown ? cols.slice(0, 1) : [];
      const label = row.footer ? footLabel(row, view.groupBy, own, view.messages) : view.messages.groupRow(groupLabel(row, view.groupBy, own, view.messages.aggregate), row);
      const totals = out.slice(1).map((o, i) => (shown ? aggCell(o, i + 1, row.aggregates) : null));
      rows.push({ cells: [bold(label), ...totals.map((c) => (c === null ? null : bold(c)))], level: Math.min(row.depth + (row.footer ? 1 : 0), MAX_LEVEL) });
      continue;
    }
    const record = view.get(row.id);
    const level = flat ? 0 : (row.group === null ? 0 : (view.groupBy?.length ?? 0)) + row.level;
    const heads = lay && headsOf(lay.cols, record, lay.left, lay.right, lay.tree);
    /** Under another cell of the sheet. One whose covering column the sheet lacks is written. */
    const covered = spots.map((at) => heads != null && at >= 0 && heads[at] !== at && spots.includes(heads[at]!));
    spots.forEach((at, d) => {
      let to = d + 1;
      while (covered[to] && heads![spots[to]!] === at) to++;
      if (to > d + 1) merges.push({ row: rows.length, col: d, rows: 1, cols: to - d });
    });
    const cells = out.map((o, d) => (covered[d] ? null : format === 'csv' ? recordCell(o, d, record) : noted(recordCell(o, d, record), view.note?.(record, o.id))));
    rows.push({ cells, level: Math.min(level, MAX_LEVEL) });
    if (write || view.dress) lines.push({ at: rows.length, id: row.id, record, cells });
  }
  write?.(lines, cols);
  const last = rows.length;
  if (!view.totalsOnTop) rows.push(...totals);
  const head = bands.length;
  const validations = !options.lists || format === 'csv' || last === first ? [] : out.flatMap((o, col): ListValidation[] => {
    const { options: choices, basis, values } = o.col;
    if (!choices?.length || isDate[col] || basis || values) return [];
    // A boolean cell shows as TRUE or FALSE, and the list names it so.
    const list = choices.map((v) => (looks[col] || !o.col.format ? v : o.col.format(v, undefined as R))).flatMap((v) => (v === null || v === '' ? [] : [typeof v === 'boolean' ? String(v).toUpperCase() : v]));
    return list.length ? [{ row: first, col, rows: last - first, cols: 1, list }] : [];
  });
  const sheet: Sheet = {
    name: view.name,
    rows,
    columns: out.map((o) => ({ width: Math.round(o.setting.width / PX_PER_CHAR) })),
    freeze: { rows: bands.length + 1 + (view.totalsOnTop ? totals.length : 0), cols: pinned },
    ...(merges.length && { merges }),
    ...(options.autoFilter && format !== 'csv' && { autoFilter: { row: head, col: 0, rows: last - head, cols: out.length } }),
    ...(validations.length && { validations }),
  };
  return view.dress?.(sheet, lines.map(({ at, id, record }) => ({ row: at - 1, id, record })), cols) ?? sheet;
}

/** The rows of a server in place of those the grid holds. */
const viewOfAll = <R>({ rows, records, totals, groupBy }: AllRows<R>): Pick<SheetView<R>, 'derived' | 'totals' | 'get' | 'groupBy'> => ({
  derived: { rows, count: rows.length, totals: totals ?? {}, indexOf: () => -1 },
  totals: totals !== undefined,
  get: (id) => records.get(id) as R,
  groupBy,
});

/**
 * What the grid shows, as a `@flowact/export` sheet for `toCsv(sheet.rows)` or `toXlsx({ sheets: [sheet] })`:
 * a bold header row, every derived row in display order (sort, filter, and collapse applied, scrolled out or not)
 * over the visible columns, and the summary row. For 'xlsx' a cell's note (`GridOptions.notes`) goes with it. Record cells hold the value (the `format` text when the column has
 * one); a date column's ISO value becomes ISO 8601 text for 'csv' and a date or date-time cell for 'xlsx', in the
 * grid's zone. A group row holds its label in the first cell and its outline level; the summary row holds each
 * aggregate as a value. The sheet is named after `label`, freezes the header row and the start-pinned columns, and
 * takes the column widths. Throws in range mode without `options.rows`, since the grid holds only the loaded rows.
 *
 * `options.columns` picks the columns, visible or hidden, in its order, each with its own header text and number
 * format; the freeze then covers the leading columns pinned at the start on screen. `options.style` styles each record cell,
 * such as a fill and a text colour. Group rows keep the label the grid shows. `options.rows` writes the selected records
 * alone, or with the result of `loadAllRows` every row of a server. Throws a RangeError for an unknown id. `autoFilter`,
 * `lists` and `currency` add a filter, lists of choices, and a currency; a sheet without them is as it was.
 *
 * A pivot's sheet is its view: a row per header band, each band of two or more columns merged, the header row, the body
 * lines in display order with their tree level, and the total line. Row header cells hold the labels on screen; value
 * cells hold each aggregate as the summary row does. A pivot refused as too large gives one cell, the refusal. A
 * pivot's sheet takes no options but `formatRules`.
 *
 * `options.format` is 'xlsx' unless given. A separate export, so a grid alone does not carry it.
 */
export function gridSheet<R>(grid: PlainGrid<R>, options: SheetOptions<R> = {}): Sheet {
  if (typeof options !== 'object') throw new TypeError("gridSheet takes the format in its options: { format: 'csv' }");
  const read = STATE.get(grid);
  if (!read) throw new TypeError('gridSheet takes a grid that createGrid or createPlainGrid made');
  const { format = 'xlsx', rows } = options;
  const state = read();
  const all = typeof rows === 'object' ? rows : undefined;
  const sheet = state[17](format, all !== undefined) as Sheet | SheetView<R>;
  const [root, layout, source, , bands, pview] = state;
  const formats = state[20];
  const dress = format === 'xlsx' && formats && (options.formatRules as unknown as WriteFormatRules | undefined);
  if ('rows' in sheet) {
    const top = bands.length + 1;
    return dress && pview && !root.hidden ? dress(sheet, root, formats, state[16].rows.flatMap((row, i) => (row.kind === 'record' ? [{ row: top + i, id: row.id, record: source.get(row.id) }] : [])), layout.cols) : sheet;
  }
  return sheetOf({ ...sheet, locale: state[12], ...(all && viewOfAll(all)), ...(dress && { dress: (made: Sheet, lines: readonly FormattedLine<R>[], cols: readonly Column<R>[]) => dress(made, root, formats as unknown as FormatPart<R>, lines, cols) }) }, format, options);
}
