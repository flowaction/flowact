import { cellsOf, ImportError, isoDate, valueOf, type CellValue, type Row } from './sheet.ts';

export interface CsvOptions {
  /** Single character other than `"`, CR, or LF. Default `,`. */
  readonly delimiter?: string;
  /** Prefix U+FEFF so Excel opens the file as UTF-8. Default false. */
  readonly bom?: boolean;
  /**
   * Text cells that start with `=`, `+`, `-`, `@` (or their full-width forms), tab, CR, or LF get a
   * leading `'` and are quoted, so a spreadsheet shows them as text instead of running them as
   * formulas (OWASP CSV injection). Number cells are left alone. Default true.
   */
  readonly escapeFormulas?: boolean;
}

const FORMULA_START = /^[=+\-@\t\r\n＝＋－＠]/;
const BOM = '﻿';

/**
 * RFC 4180 text: CRLF line ends, fields quoted when they hold the delimiter, `"`, CR, or LF.
 * NaN and infinite numbers become an empty field: CSV has no error value, and the text "NaN" would
 * import as a string (XLSX writes them as #NUM!).
 */
export function toCsv(rows: readonly Row[], options: CsvOptions = {}): string {
  const delimiter = checkDelimiter(options.delimiter ?? ',');
  const guard = options.escapeFormulas ?? true;
  const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
  const field = (value: CellValue): string => {
    if (value === null || (typeof value === 'number' && !Number.isFinite(value))) return '';
    if (typeof value === 'string' && guard && FORMULA_START.test(value)) return quote(`'${value}`);
    const s = typeof value === 'string' ? value : typeof value === 'object' ? isoDate(value) : String(value);
    return s.includes(delimiter) || /["\r\n]/.test(s) ? quote(s) : s;
  };
  const lines = rows.map((row) => cellsOf(row).map((cell) => field(valueOf(cell))).join(delimiter));
  return (options.bom ? BOM : '') + lines.join('\r\n') + (lines.length ? '\r\n' : '');
}

function checkDelimiter(delimiter: string): string {
  if (delimiter.length !== 1 || /["\r\n]/.test(delimiter)) throw new RangeError(`invalid CSV delimiter ${JSON.stringify(delimiter)}`);
  return delimiter;
}

export interface ParseCsvOptions {
  /**
   * Single character other than `"`, CR, or LF. Default: the character of a leading `sep=<char>` line,
   * else sniffed among `,` `;` tab `|` from the first records.
   */
  readonly delimiter?: string;
  /** Largest input accepted, in UTF-8 bytes. Default 64 MiB. */
  readonly maxBytes?: number;
  /** Most records accepted. Default 1,048,576, the Excel row limit. */
  readonly maxRows?: number;
  /** Most fields accepted across all records, empty ones included. Default 2,097,152 (2^21). */
  readonly maxCells?: number;
}

export interface RaggedRow {
  /** 1-based record number, the row a spreadsheet shows the record on. */
  readonly row: number;
  readonly cells: number;
}

export interface ParsedCsv {
  readonly rows: string[][];
  readonly delimiter: string;
  /** Records whose field count differs from the first record's. */
  readonly ragged: readonly RaggedRow[];
}

const MiB = 1 << 20;
const QUOTE = 0x22;
const CR = 0x0d;
const LF = 0x0a;
const SNIFF_CANDIDATES = [',', ';', '\t', '|'];
const SNIFF_RECORDS = 100;
const SEP_LINE = /^sep=([^"\r\n])(?:\r\n|\n|\r|$)/;

/**
 * RFC 4180 reader. Records end in CRLF, LF, or a lone CR; quoted fields may hold the delimiter,
 * line breaks, and `""`. Like Excel it keeps a stray quote inside an unquoted field, and text after
 * a closing quote, as literal characters. An opening quote that never closes is an `ImportError`,
 * since it would swallow the rest of the file into one field. Fields stay text. A first line
 * `sep=<char>`, which Excel reads as the delimiter and does not show, is not a record.
 */
export function parseCsv(text: string, options: ParseCsvOptions = {}): ParsedCsv {
  const maxBytes = options.maxBytes ?? 64 * MiB;
  const maxRows = options.maxRows ?? 1_048_576;
  const maxCells = options.maxCells ?? 2 ** 21;
  if (text.length > maxBytes || (text.length * 3 > maxBytes && utf8Length(text, maxBytes) > maxBytes)) {
    throw new ImportError('max-bytes', `CSV input is larger than maxBytes (${maxBytes} bytes); pass a larger maxBytes to read it`);
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const sep = SEP_LINE.exec(text);
  if (sep) text = text.slice(sep[0].length);
  const delimiter = options.delimiter !== undefined ? checkDelimiter(options.delimiter) : (sep?.[1] ?? sniff(text));
  const { rows, over, unterminated } = scan(text, delimiter, maxRows, maxCells);
  if (over === 'rows') throw new ImportError('max-rows', `CSV input has more than maxRows (${maxRows}) records; pass a larger maxRows to read it`);
  if (over === 'cells') {
    throw new ImportError('max-cells', `CSV input has more than maxCells (${maxCells}) fields by record ${rows.length + 1}; pass a larger maxCells to read it`);
  }
  if (unterminated) throw new ImportError('unterminated-quote', `record ${unterminated} opens a quoted field that never closes`);
  const width = rows[0]?.length ?? 0;
  const ragged: RaggedRow[] = [];
  rows.forEach((row, i) => {
    if (row.length !== width) ragged.push({ row: i + 1, cells: row.length });
  });
  return { rows, delimiter, ragged };
}

/**
 * The candidate under which the largest share of the sampled records has one common field count
 * above one; the wider split wins a tie. A share, not a count: where quotes start a field depends on
 * the delimiter, so each candidate can see a different number of records.
 */
function sniff(text: string): string {
  let best = ',';
  let bestShare = 0;
  let bestWidth = 0;
  for (const delimiter of SNIFF_CANDIDATES) {
    const { rows, unterminated } = scan(text, delimiter, SNIFF_RECORDS);
    if (unterminated) continue;
    const frequency = new Map<number, number>();
    for (const row of rows) frequency.set(row.length, (frequency.get(row.length) ?? 0) + 1);
    for (const [width, count] of frequency) {
      const share = count / rows.length;
      if (width > 1 && (share > bestShare || (share === bestShare && width > bestWidth))) {
        [best, bestShare, bestWidth] = [delimiter, share, width];
      }
    }
  }
  return best;
}

/**
 * Records up to `maxRows` holding up to `maxCells` fields. `over` names the limit that stopped the scan
 * with input left; `unterminated` is the record number of an unclosed quote.
 */
function scan(text: string, delimiter: string, maxRows: number, maxCells = Infinity): { rows: string[][]; over?: 'rows' | 'cells'; unterminated: number } {
  const rows: string[][] = [];
  let cells = 0;
  const n = text.length;
  const d = delimiter.charCodeAt(0);
  const fieldEnd = (from: number) => {
    let i = from;
    for (let c = text.charCodeAt(i); i < n && c !== d && c !== CR && c !== LF; c = text.charCodeAt(++i));
    return i;
  };
  let i = 0;
  while (i < n) {
    if (rows.length === maxRows) return { rows, over: 'rows', unterminated: 0 };
    const row: string[] = [];
    for (;;) {
      if (++cells > maxCells) return { rows, over: 'cells', unterminated: 0 };
      let field = '';
      if (text.charCodeAt(i) === QUOTE) {
        for (let from = i + 1; ; ) {
          const q = text.indexOf('"', from);
          if (q < 0) return { rows, unterminated: rows.length + 1 };
          field += text.slice(from, q);
          if (text.charCodeAt(q + 1) !== QUOTE) {
            i = q + 1;
            break;
          }
          field += '"';
          from = q + 2;
        }
      }
      const end = fieldEnd(i);
      row.push(field + text.slice(i, end));
      i = end;
      if (i >= n || text.charCodeAt(i) !== d) break;
      i++;
    }
    if (text.charCodeAt(i) === CR) i++;
    if (text.charCodeAt(i) === LF) i++;
    rows.push(row);
  }
  return { rows, unterminated: 0 };
}

/** UTF-8 length of `text`; counting stops once it passes `stopAbove`. */
function utf8Length(text: string, stopAbove: number): number {
  let bytes = 0;
  for (let i = 0; i < text.length && bytes <= stopAbove; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c < 0xdc00 && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}
