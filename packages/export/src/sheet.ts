/**
 * Export data shape shared by the CSV and XLSX writers: a workbook of sheets, each a list of rows
 * of cells. Styling is a closed set of fields (font, number format, colours, borders, alignment), not CSS.
 */

/** A calendar date without time zone. `m` is 1-12. */
export interface DateParts {
  readonly y: number;
  readonly m: number;
  readonly d: number;
}

export type CellValue = string | number | boolean | DateParts | null;

/** Number formats the writer knows. Each maps to one fixed Excel format code. */
export type NumberFormat =
  | 'general'
  | 'integer'
  | 'decimal'
  | 'thousands'
  | 'thousands-decimal'
  | 'percent'
  | 'percent-decimal'
  | 'date'
  | 'datetime'
  /** Clock time (`h:mm`) of a value in days: the whole days are not shown, so 45000.5 shows 12:00. */
  | 'time'
  /** Elapsed hours and minutes past 24 (`[h]:mm`) of a value in days: 1.5 shows 36:00. */
  | 'duration'
  | 'text';

/** An opaque sRGB colour `#rrggbb`. The type stops CSS names and `rgb()`; `toXlsx` refuses any other length or digit. */
export type HexColor = `#${string}`;

/** The line on one side of a cell, by its name in the file format. */
export interface BorderLine {
  readonly style: 'thin' | 'medium' | 'thick' | 'dashed' | 'dotted' | 'double' | 'hair' | 'mediumDashed' | 'dashDot' | 'mediumDashDot' | 'dashDotDot' | 'mediumDashDotDot' | 'slantDashDot';
  /** Black in most programs when absent. `readXlsx` returns it lower-case. */
  readonly color?: HexColor;
}

/** The sides of a cell that have a line. */
export interface CellBorder {
  readonly left?: BorderLine;
  readonly right?: BorderLine;
  readonly top?: BorderLine;
  readonly bottom?: BorderLine;
}

export interface CellStyle {
  readonly bold?: boolean;
  readonly italic?: boolean;
  readonly format?: NumberFormat;
  /**
   * A number format code in the notation of the file format, in place of `format`: `0.0 "h"`, `#,##0;[Red]-#,##0`. A `,`
   * and a `.` in it stand for the separators of whoever opens the file. `currencyFormat` makes one for a currency.
   */
  readonly formatCode?: string;
  /** Solid background colour. `readXlsx` returns it lower-case. */
  readonly fill?: HexColor;
  /** Text colour. `readXlsx` returns it lower-case. */
  readonly color?: HexColor;
  readonly border?: CellBorder;
  /** Left and right are those of the screen, in a right-to-left sheet too. Without it numbers stand right and text left. */
  readonly align?: 'left' | 'center' | 'right' | 'justify';
  /** Bottom when absent. */
  readonly verticalAlign?: 'top' | 'center' | 'bottom' | 'justify';
  /** Breaks long text over lines. A text with a line break of its own always wraps. */
  readonly wrap?: boolean;
}

/** A note on a cell, which `toXlsx` writes as a cell note and `toCsv` leaves out. */
export interface SheetNote {
  readonly text: string;
  readonly author?: string;
}

export interface StyledCell {
  /** With a `formula`, the result to show until the file is calculated, and what `toCsv` writes. */
  readonly value: CellValue;
  /**
   * What the spreadsheet calculates, such as `SUM(B2:B9)`: English function names, a comma between arguments. This is
   * the only thing written as a formula. A `value` that starts with `=`, `+`, `-` or `@` is text. Never build one from
   * text a user typed.
   */
  readonly formula?: string;
  readonly style?: CellStyle;
  readonly note?: SheetNote;
}

export type Cell = CellValue | StyledCell;

export interface SheetRow {
  readonly cells: readonly Cell[];
  /** Outline level 0-7. Rows after this one with a deeper level are its group. */
  readonly level?: number;
  /** Collapse this row's group: the deeper rows that follow are written hidden. */
  readonly collapsed?: boolean;
}

export type Row = readonly Cell[] | SheetRow;

export interface Column {
  /** Width in characters of the default font. */
  readonly width?: number;
  /** Default format for cells in this column that carry no format of their own. */
  readonly format?: NumberFormat;
  /** `CellStyle.formatCode` for those cells, in place of `format`. */
  readonly formatCode?: string;
}

/** Zero-based, inclusive top-left corner plus a span. */
export interface MergeRange {
  readonly row: number;
  readonly col: number;
  readonly rows: number;
  readonly cols: number;
}

/** A block of cells: the zero-based top-left corner plus a span. */
export type SheetRange = MergeRange;

/** Cells that take one of a list of values, which the spreadsheet offers in a menu. It refuses any other typed value. */
export interface ListValidation extends SheetRange {
  /** What the cells hold, a number as a number. At least one. */
  readonly list: readonly (string | number)[];
}

declare const conditionalBrand: unique symbol;
/** The type of `Sheet.conditionalFormats`, a function whose shape is internal: `conditionalFormats` makes one. */
export type ConditionalFormats = ((internal: never) => unknown) & { readonly [conditionalBrand]: true };

/** How a sheet prints. */
export interface SheetPrint {
  /** Rows at the top and columns at the start that repeat on every page. `freeze` of the sheet has this shape. */
  readonly titles?: { readonly rows?: number; readonly cols?: number };
  /** Default: what the printer of whoever prints it has. */
  readonly size?: 'A3' | 'A4' | 'A5' | 'Letter' | 'Legal' | 'Tabloid';
  readonly orientation?: 'portrait' | 'landscape';
  /** Shrinks the sheet to this many pages across and down. A number left out is as many as it takes: `{ width: 1 }` keeps every column on the page. */
  readonly fit?: { readonly width?: number; readonly height?: number };
  /** Inches on each side. Default 0.7 left and right, 0.75 top and bottom. */
  readonly margins?: { readonly left?: number; readonly right?: number; readonly top?: number; readonly bottom?: number };
}

/** Paper sizes by their number in the file format. */
export const PAPER: Readonly<Record<NonNullable<SheetPrint['size']>, number>> = { Letter: 1, Tabloid: 3, Legal: 5, A3: 8, A4: 9, A5: 11 };
/** The words of the types above, which the writer checks and the reader knows. */
export const BORDER_STYLES: readonly BorderLine['style'][] = ['thin', 'medium', 'thick', 'dashed', 'dotted', 'double', 'hair', 'mediumDashed', 'dashDot', 'mediumDashDot', 'dashDotDot', 'mediumDashDotDot', 'slantDashDot'];
export const ALIGNS: readonly NonNullable<CellStyle['align']>[] = ['left', 'center', 'right', 'justify'];
export const VERTICAL_ALIGNS: readonly NonNullable<CellStyle['verticalAlign']>[] = ['top', 'center', 'bottom', 'justify'];

/** A PNG picture over the sheet whose top-left corner sits on the top-left corner of a cell. */
export interface SheetImage {
  /** PNG file bytes. */
  readonly png: Uint8Array;
  /** Zero-based cell under the picture's top-left corner. */
  readonly row: number;
  readonly col: number;
  /** Shown size in whole pixels at 96 per inch, whatever the PNG's own size. */
  readonly width: number;
  readonly height: number;
  /** Alternative text that screen readers announce. */
  readonly alt?: string;
}

export interface Sheet {
  readonly name: string;
  readonly rows: readonly Row[];
  readonly columns?: readonly Column[];
  readonly freeze?: { readonly rows?: number; readonly cols?: number };
  readonly merges?: readonly MergeRange[];
  /** Pictures in drawing order: a later one covers an earlier one. */
  readonly images?: readonly SheetImage[];
  /** Puts filter buttons on the first row of this range, over the rows below it. */
  readonly autoFilter?: SheetRange;
  readonly validations?: readonly ListValidation[];
  /** `conditionalFormats([...])`: looks the spreadsheet gives cells by their values. `toCsv` and `readXlsx` leave them out. */
  readonly conditionalFormats?: ConditionalFormats;
  readonly print?: SheetPrint;
}

export interface Workbook {
  readonly sheets: readonly Sheet[];
}

/** The hidden sheet `toXlsx` keeps long lists on, which `readXlsx` takes back into the validations. */
export const LISTS_SHEET = 'flowact_lists';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export const isPng = (bytes: Uint8Array): boolean => PNG_SIGNATURE.every((b, i) => bytes[i] === b);

/** DrawingML EMU per pixel: 914,400 per inch over 96 pixels per inch. */
export const EMU_PER_PX = 9525;

export const cellsOf = (row: Row): readonly Cell[] => ('cells' in row ? row.cells : row);

export const isStyled = (cell: Cell): cell is StyledCell => typeof cell === 'object' && cell !== null && 'value' in cell;

export const valueOf = (cell: Cell): CellValue => (isStyled(cell) ? cell.value : cell);

/** Zero-based column index to its spreadsheet letters: 0 -> A, 25 -> Z, 26 -> AA. */
export function columnLetter(index: number): string {
  if (!Number.isSafeInteger(index) || index < 0) throw new RangeError(`column index must be a non-negative integer, got ${index}`);
  let s = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

const DAY_MS = 86_400_000;

function utcDays({ y, m, d }: DateParts): number {
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d);
  if (!Number.isInteger(y) || date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    throw new RangeError(`invalid date ${y}-${m}-${d}`);
  }
  return date.getTime() / DAY_MS;
}

const SERIAL_EPOCH = utcDays({ y: 1899, m: 12, d: 30 });
const MARCH_1900 = utcDays({ y: 1900, m: 3, d: 1 });

/**
 * Excel 1900-system serial, or null outside 1900-01-01..9999-12-31. Excel counts a nonexistent
 * 1900-02-29, so dates before 1900-03-01 sit one lower than a plain day count.
 */
export function dateSerial(date: DateParts): number | null {
  const days = utcDays(date);
  if (date.y < 1900 || date.y > 9999) return null;
  return days - SERIAL_EPOCH - (days < MARCH_1900 ? 1 : 0);
}

const pad = (n: number, width: number) => String(n).padStart(width, '0');

export const isoDate = (date: DateParts): string => {
  utcDays(date);
  return `${date.y < 0 ? '-' : ''}${pad(Math.abs(date.y), 4)}-${pad(date.m, 2)}-${pad(date.d, 2)}`;
};

const MAX_SHEET_NAME = 31;
const FORBIDDEN = /[\\/?*:[\]\u0000-\u001f\u007f\uFFFE\uFFFF]/g;

/**
 * Excel-legal, unique sheet names in input order: forbidden characters `\ / ? * : [ ]`, control characters,
 * and the XML non-characters U+FFFE and U+FFFF become `_`, edge apostrophes are dropped, length is capped at 31, an empty name becomes
 * `Sheet<n>`, and case-insensitive duplicates get a ` (2)`, ` (3)` suffix.
 */
export function sheetNames(names: readonly string[]): string[] {
  const taken = new Set<string>();
  return names.map((raw, i) => {
    let base = raw.replace(FORBIDDEN, '_').replace(/^'+|'+$/g, '');
    if (base === '' || base.toLowerCase() === 'history') base = `Sheet${i + 1}`;
    base = cap(base, MAX_SHEET_NAME).replace(/'+$/, '');
    let name = base;
    for (let n = 2; taken.has(name.toLowerCase()); n++) {
      const suffix = ` (${n})`;
      name = cap(base, MAX_SHEET_NAME - suffix.length).replace(/'+$/, '') + suffix;
    }
    taken.add(name.toLowerCase());
    return name;
  });
}

/** Cuts to `max` UTF-16 units without splitting a surrogate pair. */
export function cap(s: string, max: number): string {
  if (s.length <= max) return s;
  const code = s.charCodeAt(max - 1);
  return s.slice(0, code >= 0xd800 && code <= 0xdbff ? max - 1 : max);
}

/**
 * Inverse of `dateSerial`: the calendar date of a whole 1900-system serial, or null for a fraction,
 * a serial outside 1..2958465, or 60, Excel's nonexistent 1900-02-29.
 */
export function dateFromSerial(serial: number): DateParts | null {
  if (!Number.isInteger(serial) || serial < 1 || serial > 2_958_465 || serial === 60) return null;
  const date = new Date((serial + SERIAL_EPOCH + (serial < 60 ? 1 : 0)) * DAY_MS);
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
}

/** Why a reader refused its input. Each `max-*` code names the option whose limit the input exceeded. */
export type ImportErrorCode =
  | 'max-bytes'
  | 'max-rows'
  | 'max-cells'
  | 'max-uncompressed'
  | 'unterminated-quote'
  | 'corrupt-zip'
  | 'zip64'
  | 'encrypted'
  | 'unsupported-compression'
  | 'not-xlsx'
  | 'doctype'
  | 'bad-xml'
  | 'max-columns'
  | 'not-table'
  | 'no-rows';

export class ImportError extends Error {
  override readonly name = 'ImportError';
  readonly code: ImportErrorCode;
  constructor(code: ImportErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}
