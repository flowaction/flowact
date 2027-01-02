/**
 * From a file of a user to records: what table is in it, which of its columns goes to which field, and for each cell the
 * value of its field or what is wrong with it. Nothing here draws or saves. The file is untrusted: its size is limited, no
 * formula in it runs, and every cell is a text, a number, or a yes or no that a page shows as text.
 */
import { parseCsv } from './csv.ts';
import { cellsOf, columnLetter, dateFromSerial, ImportError, isoDate, isStyled, valueOf, type Cell } from './sheet.ts';
import { isHidden, readXlsx } from './xlsx-read.ts';

/** A cell of a file, and the value of a field. Dates are ISO 8601 text: `2026-03-04`, or `2026-03-04T13:30:00` with a time, and the zone after it where the file says one. */
export type ImportValue = string | number | boolean | null;

export interface ImportRow {
  /** The number a spreadsheet shows the row with, from 1. */
  readonly row: number;
  readonly cells: readonly ImportValue[];
}

/** The table of a file, as plain data that a worker can post. */
export interface ImportTable {
  /** The names in the first row that is not empty. A column without one has its letter, such as `C`. */
  readonly columns: readonly string[];
  /** The rows under it, without the empty ones. */
  readonly rows: readonly ImportRow[];
  /** The sheets of a workbook. None for a CSV file. */
  readonly sheets: readonly string[];
  /** What the text of a CSV file was read as, such as `utf-8`. Absent for a workbook. */
  readonly encoding?: string;
}

export interface ReadTableOptions {
  /** Largest file, in bytes. Default 32 MiB. */
  readonly maxBytes?: number;
  /** Most rows under the names. Default 100,000. */
  readonly maxRows?: number;
  /** Most columns. Default 200. */
  readonly maxColumns?: number;
  /** Most cells, over all sheets of a workbook. Default 2,097,152. */
  readonly maxCells?: number;
  /** The sheet of a workbook to read. Default the first one that is not empty, and not hidden unless all of those are. */
  readonly sheet?: string;
  /** The encoding of a CSV file that is neither UTF-8 nor says what it is. Default `windows-1252`. */
  readonly encoding?: string;
}

declare const TextDecoder: new (label?: string, options?: { fatal?: boolean }) => { decode(bytes: Uint8Array): string };
declare const performance: { now(): number };
declare function setTimeout(run: () => void): unknown;

const MiB = 1 << 20;
const SECONDS = 86_400;
const two = (n: number): string => String(n).padStart(2, '0');
const clock = (seconds: number): string => `${two(Math.floor(seconds / 3600))}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;

/** A cell of a workbook as the text or number a user sees in it. */
function plain(cell: Cell): ImportValue {
  const value = valueOf(cell);
  // A formula with no result in the file: its text, so an empty cell never stands for it in silence.
  if (value === null) return isStyled(cell) && cell.formula ? `=${cell.formula}` : null;
  if (typeof value === 'object') return isoDate(value);
  const format = isStyled(cell) ? cell.style?.format : undefined;
  // A date that is still a number has a time the cell does not show.
  if (typeof value !== 'number' || (format !== 'date' && format !== 'datetime' && format !== 'time' && format !== 'duration')) return value;
  const seconds = Math.round(value * SECONDS);
  // `36:00:00`, and not the 1.5 days the file holds: no field can tell those from 1.5 hours.
  if (format === 'duration') return `${seconds < 0 ? '-' : ''}${clock(Math.abs(seconds))}`;
  if (format === 'time') return clock(seconds % SECONDS);
  const day = dateFromSerial(Math.floor(seconds / SECONDS));
  return day ? `${isoDate(day)}${seconds % SECONDS ? `T${clock(seconds % SECONDS)}` : ''}` : value;
}

function textOf(bytes: Uint8Array, fallback: string): { readonly text: string; readonly encoding: string } {
  const [a, b] = bytes;
  const wide = a === 0xff && b === 0xfe ? 'utf-16le' : a === 0xfe && b === 0xff ? 'utf-16be' : undefined;
  if (wide) return { text: new TextDecoder(wide).decode(bytes), encoding: wide };
  // No text has a zero byte, and pictures, PDF files, and old workbooks have some.
  if (bytes.includes(0)) throw new ImportError('not-table', 'the file is neither a workbook nor text');
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'utf-8' };
  } catch {
    return { text: new TextDecoder(fallback).decode(bytes), encoding: fallback };
  }
}

const isEmpty = (value: ImportValue): boolean => value === null || (typeof value === 'string' && value.trim() === '');

/**
 * The table in an XLSX, CSV, or TSV file (a `File` or its bytes), told apart by content and not by name. An `ImportError` says why a file is
 * refused; `importRefusal` puts it in words. It touches no page, so it runs in a worker too.
 */
export async function readTable(file: Uint8Array | { readonly size: number; arrayBuffer(): Promise<ArrayBuffer> }, options: ReadTableOptions = {}): Promise<ImportTable> {
  const { maxBytes = 32 * MiB, maxRows = 100_000, maxColumns = 200, maxCells } = options;
  const cells = maxCells === undefined ? {} : { maxCells };
  if ((file instanceof Uint8Array ? file.length : file.size) > maxBytes) throw new ImportError('max-bytes', `the file is larger than maxBytes (${maxBytes} bytes)`);
  const bytes = file instanceof Uint8Array ? file : new Uint8Array(await file.arrayBuffer());
  let sheets: readonly string[] = [];
  let encoding: string | undefined;
  let rows: readonly (readonly ImportValue[])[];
  const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (zipped || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) {
    const book = (await readXlsx(bytes, { full: true, ...cells })).sheets;
    sheets = book.map((s) => s.name);
    const filled = (s: (typeof book)[number]): boolean => s.rows.some((row) => cellsOf(row).some((c) => !isEmpty(plain(c))));
    const chosen = options.sheet === undefined ? (book.find((s) => !isHidden(s) && filled(s)) ?? book.find(filled)) : book.find((s) => s.name === options.sheet);
    if (options.sheet !== undefined && !chosen) throw new RangeError(`there is no sheet ${JSON.stringify(options.sheet)}`);
    rows = (chosen?.rows ?? []).map((row) => cellsOf(row).map(plain));
  } else {
    const read = textOf(bytes, options.encoding ?? 'windows-1252');
    encoding = read.encoding;
    rows = parseCsv(read.text, { maxBytes: Infinity, ...cells }).rows;
  }
  const kept: ImportRow[] = [];
  let width = 0;
  rows.forEach((cells, i) => {
    const last = cells.findLastIndex((c) => !isEmpty(c));
    if (last < 0) return;
    width = Math.max(width, last + 1);
    kept.push({ row: i + 1, cells });
  });
  const [head, ...body] = kept;
  if (!head) throw new ImportError('no-rows', 'the file has no row');
  if (width > maxColumns) throw new ImportError('max-columns', `the table has more than maxColumns (${maxColumns}) columns`);
  if (body.length > maxRows) throw new ImportError('max-rows', `the table has more than maxRows (${maxRows}) rows`);
  const columns = Array.from({ length: width }, (_, c) => {
    const name = head.cells[c] ?? null;
    return isEmpty(name) ? columnLetter(c) : String(name).trim();
  });
  return { columns, rows: body, sheets, ...(encoding !== undefined && { encoding }) };
}

export type ImportFieldType = 'text' | 'number' | 'date' | 'set' | 'boolean';

/** One field of your records that a file can fill. */
export interface ImportField {
  readonly key: string;
  /** What the user calls it. A column of this name is matched to it. */
  readonly label: string;
  /** Other names its column has in files. */
  readonly names?: readonly string[];
  /** Default `text`. */
  readonly type?: ImportFieldType;
  /** True makes an empty cell a problem. */
  readonly required?: boolean;
  /** The values of a `set`. A cell may have the value or the label, in any case. */
  readonly options?: readonly (string | { readonly value: string; readonly label: string })[];
  /** Words for yes and no in a `boolean` beside true, yes, y, 1 and false, no, n, 0. */
  readonly yes?: readonly string[];
  readonly no?: readonly string[];
  /** Your own rule: what is wrong with the value, or null. Not asked for an empty cell. `values` has the whole row, null where a cell has a problem. */
  readonly validate?: (value: Exclude<ImportValue, null>, values: Readonly<Record<string, ImportValue>>) => string | null;
}

/** For the `key` of a field, the index of the column that fills it. */
export type ImportMatch = Readonly<Record<string, number>>;

/** Case, spaces, accents of width, and signs do not count in a name: `E-Mail` is `email`. */
const folded = (name: string): string => name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');

/** Which column goes to which field, by name. A field that finds none is left out, and no column goes to two fields. */
export function matchColumns(columns: readonly string[], fields: readonly ImportField[]): ImportMatch {
  const names = columns.map(folded);
  const taken = new Set<number>();
  const found: [string, number][] = [];
  // The labels of all fields come before the other names of any.
  for (const namesOf of [(f: ImportField) => [f.label, f.key], (f: ImportField) => f.names ?? []])
    for (const field of fields) {
      if (found.some(([key]) => key === field.key)) continue;
      const wanted = new Set(namesOf(field).map(folded).filter((s) => s !== ''));
      const at = names.findIndex((name, i) => !taken.has(i) && wanted.has(name));
      if (at < 0) continue;
      taken.add(at);
      found.push([field.key, at]);
    }
  return Object.fromEntries(found);
}

/** How the dates or the numbers of a column are written: the order of day, month, and year, or the sign of the decimals. */
export type ImportReading = 'dmy' | 'mdy' | 'ymd' | 'point' | 'comma';
/** For the `key` of a field, the answer to its question. */
export type ImportReadings = Readonly<Record<string, ImportReading>>;

/** What a text is in each way it can be read, and whether that has to be asked. */
interface Ways<V> {
  readonly ways: Partial<Record<ImportReading, V>>;
  readonly asks: boolean;
}

const YEAR_FIRST = /^(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})\.?(?:(?:\s*T\s*|\s+)(.+))?$/i;
const YEAR_LAST = /^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4}|\d{2})(?:(?:\s*T\s*|,?\s+)(.+))?$/i;
const TIME = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:\s*([ap])\.?m\.?|(Z|[+-]\d{2}:?\d{2}))?$/i;

/** `T13:30:00`, with its zone if it has one, nothing for no time, and undefined for a text that is none. */
function timeIn(text: string | undefined): string | undefined {
  if (text === undefined) return '';
  const m = TIME.exec(text.trim());
  if (!m) return undefined;
  let hour = Number(m[1]);
  if (m[4]) {
    if (hour < 1 || hour > 12) return undefined;
    hour = (hour % 12) + (m[4].toLowerCase() === 'p' ? 12 : 0);
  }
  const [minute, second] = [Number(m[2]), Number(m[3] ?? 0)];
  return hour < 24 && minute < 60 && second < 60 ? `T${clock(hour * 3600 + minute * 60 + second)}${(m[5] ?? '').toUpperCase()}` : undefined;
}

function dateWays(text: string): Ways<string> {
  const first = YEAR_FIRST.exec(text);
  const m = first ?? YEAR_LAST.exec(text);
  const time = m ? timeIn(m[4]) : undefined;
  if (!m || time === undefined) return { ways: {}, asks: false };
  const ways: Partial<Record<ImportReading, string>> = {};
  const put = (reading: ImportReading, year: string, month: string, day: string): void => {
    const y = year.length > 2 ? Number(year) : Number(year) + (Number(year) < 50 ? 2000 : 1900);
    try {
      ways[reading] = isoDate({ y, m: Number(month), d: Number(day) }) + time;
    } catch {
      // Not a day of the calendar that way.
    }
  };
  const [, a, b, c] = m as unknown as readonly [string, string, string, string];
  if (first) {
    for (const reading of ['dmy', 'mdy', 'ymd'] as const) put(reading, a, b, c);
    return { ways, asks: false };
  }
  put('dmy', c, b, a);
  put('mdy', c, a, b);
  const short = c.length === 2;
  if (short) put('ymd', a, b, c);
  else if (ways.dmy !== undefined && ways.dmy === ways.mdy) ways.ymd = ways.dmy;
  // A year of two digits leaves its century open, so it is asked even where only one order gives a day.
  return { ways, asks: short || (ways.dmy !== undefined && ways.mdy !== undefined && ways.dmy !== ways.mdy) };
}

const POINT = /^[+-]?(?:[1-9]\d{0,2}(?:,\d{2,3})*,\d{3}|\d+)?(?:\.\d+)?$/;
const COMMA = /^[+-]?(?:[1-9]\d{0,2}(?:\.\d{3})+|\d+)?(?:,\d+)?$/;
const SPACED = /^([+-]?\d{1,3}(?:[\s'’]\d{3})+)([.,]\d+)?$/;

const SMALL = /^[+-]?\d(?:\.\d{1,16})?e-\d{1,3}$/i;

/** The number a text with a decimal point stands for, or undefined where a number cannot hold all of its digits, as with that of a card. */
function held(text: string): number | undefined {
  const value = Number(text);
  const [whole = '', part = ''] = text.replace(/^[+-]?0*/, '').split('.');
  const rest = part.replace(/0+$/, '');
  if ((whole + rest).replace(/^0+/, '').length <= 15) return value;
  // A program writes a fraction with up to 17 digits, and those come back as they were.
  return whole.length <= 15 && String(Math.abs(value)) === `${whole || '0'}.${rest}` ? value : undefined;
}

function numberWays(given: string): Ways<number> {
  if (SMALL.test(given)) return { ways: { point: Number(given), ...(!given.includes('.') && { comma: Number(given) }) }, asks: false };
  const text = given.replace(/^([+\-−]?)\s*\p{Sc}\s*|\s*\p{Sc}$/gu, '$1').replace('−', '-').replace(SPACED, (_, whole: string, rest = '') => whole.replace(/[\s'’]/g, '') + rest);
  if (!/\d/.test(text)) return { ways: {}, asks: false };
  const ways: Partial<Record<ImportReading, number>> = {};
  const put = (reading: 'point' | 'comma', plain: string): void => {
    const value = held(plain);
    if (value !== undefined) ways[reading] = value;
  };
  if (POINT.test(text)) put('point', text.replaceAll(',', ''));
  if (COMMA.test(text)) put('comma', text.replaceAll('.', '').replace(',', '.'));
  return { ways, asks: ways.point !== undefined && ways.comma !== undefined && ways.point !== ways.comma };
}

/** No date or number is longer, and the patterns above take seconds on a cell of many thousand spaces. */
const MAX_VALUE = 100;
const waysOf = (type: 'date' | 'number', text: string): Ways<string | number> => (text.length > MAX_VALUE ? { ways: {}, asks: false } : type === 'date' ? dateWays(text) : numberWays(text));

/** A column whose dates or numbers can be read in more than one way. Ask the user once, and give the answer as its `ImportReadings`. */
export interface ImportQuestion {
  readonly key: string;
  readonly column: number;
  readonly type: 'date' | 'number';
  /** The first cell that can be read in more than one way, and its row. */
  readonly text: string;
  readonly row: number;
  /** The answers: what that cell is then, null for nothing, and how many cells of the column would be problems. */
  readonly choices: readonly { readonly reading: ImportReading; readonly value: string | number | null; readonly problems: number }[];
  /** The only answer that reads every cell of the column, where there is just one. Show it as chosen, and still show it. */
  readonly suggested?: ImportReading;
}

/** The questions a file leaves open, none for most files. One a column, whatever its length. */
export function importQuestions(rows: readonly ImportRow[], fields: readonly ImportField[], match: ImportMatch): readonly ImportQuestion[] {
  return fields.flatMap(({ key, type }): ImportQuestion[] => {
    const column = Object.hasOwn(match, key) ? match[key] : undefined;
    if (column === undefined || (type !== 'date' && type !== 'number')) return [];
    let asked: { readonly text: string; readonly row: number; readonly ways: Ways<string | number>['ways'] } | undefined;
    const readings: readonly ImportReading[] = type === 'date' ? ['dmy', 'mdy', 'ymd'] : ['point', 'comma'];
    const problems = new Map(readings.map((r) => [r, 0]));
    for (const { row, cells } of rows) {
      const cell = cells[column];
      if (typeof cell !== 'string' || isEmpty(cell)) continue;
      const text = cell.trim();
      const { ways, asks } = waysOf(type, text);
      if (asks) asked ??= { text, row, ways };
      for (const r of readings) if (ways[r] === undefined) problems.set(r, problems.get(r)! + 1);
    }
    if (!asked) return [];
    const { text, row, ways } = asked;
    // An answer that gives the first such cell no value is one only for a column that other cells read that way.
    const least = Math.min(...problems.values());
    const choices = readings.flatMap((reading) => (ways[reading] !== undefined || problems.get(reading) === least ? [{ reading, value: ways[reading] ?? null, problems: problems.get(reading)! }] : []));
    const whole = choices.filter((c) => c.problems === 0);
    return [{ key, column, type, text, row, choices, ...(whole.length === 1 && { suggested: whole[0]!.reading }) }];
  });
}

export type ImportProblemCode = 'required' | 'number' | 'date' | 'option' | 'boolean' | 'reading' | 'cell' | 'invalid';

/** What is wrong with a cell, for its field. */
export interface ImportProblem {
  /** As `ImportRow.row`. */
  readonly row: number;
  /** The index of its column. Absent when no column goes to a field that is `required`. */
  readonly column?: number;
  /** The field. */
  readonly key: string;
  readonly code: ImportProblemCode;
  /** In words, for the user. */
  readonly message: string;
}

export interface CheckedRow {
  readonly row: number;
  /** A value for every field, null for an empty cell and for one with a problem. */
  readonly values: Readonly<Record<string, ImportValue>>;
  /** In the order of the fields. None for a row that can be imported. */
  readonly problems: readonly ImportProblem[];
}

/** Why a file is refused, for `ImportMessages.refused`. */
export type ImportRefusalReason = 'large' | 'locked' | 'kind' | 'damaged' | 'empty';

/** What the checks say, English by default. `text` is what the cell has, cut where it is long. */
export interface ImportMessages {
  readonly required: string;
  number(text: string): string;
  date(text: string): string;
  /** `options` are the first labels of the field, and `more` how many follow. */
  option(text: string, options: readonly string[], more: number): string;
  boolean(text: string): string;
  /** A cell that can be read in more than one way, and nobody said which. */
  reading(text: string): string;
  /** A cell that holds an error of the spreadsheet, such as `#REF!`. */
  cell(text: string): string;
  refused(why: ImportRefusalReason): string;
}

const REFUSED: Readonly<Record<ImportRefusalReason, string>> = {
  large: 'This file is too large to import.',
  locked: 'This file has a password. Save a copy without one and choose that.',
  kind: 'This is not an Excel (.xlsx) or CSV file.',
  damaged: 'This file is damaged and cannot be read.',
  empty: 'This file has no rows.',
};

export const DEFAULT_IMPORT_MESSAGES: ImportMessages = {
  required: 'A value is needed',
  number: (text) => `"${text}" is not a number`,
  date: (text) => `"${text}" is not a date`,
  option: (text, options, more) => `"${text}" is not one of ${options.join(', ')}${more ? `, and ${more} more` : ''}`,
  boolean: (text) => `"${text}" is neither yes nor no`,
  reading: (text) => `"${text}" can be read in two ways`,
  cell: (text) => `The file has the error ${text} here`,
  refused: (why) => REFUSED[why],
};

/** Why `readTable` refused a file, in words for the user. An error that is none of its own is thrown again. */
export function importRefusal(error: unknown, messages?: Partial<ImportMessages>): string {
  if (!(error instanceof ImportError)) throw error;
  const { code } = error;
  const why: ImportRefusalReason = code.startsWith('max-') ? 'large' : code === 'encrypted' ? 'locked' : code === 'not-xlsx' || code === 'not-table' ? 'kind' : code === 'no-rows' ? 'empty' : 'damaged';
  return { ...DEFAULT_IMPORT_MESSAGES, ...messages }.refused(why);
}

export interface ImportPlan {
  readonly fields: readonly ImportField[];
  readonly match: ImportMatch;
  /** The answers to `importQuestions`. A cell that needs one and has none is a problem. */
  readonly readings?: ImportReadings;
  /** Replaces some of `DEFAULT_IMPORT_MESSAGES`. */
  readonly messages?: Partial<ImportMessages>;
}

const CELL_ERROR = /^#(?:N\/A|DIV\/0!|REF!|VALUE!|NAME\?|NUM!|NULL!|SPILL!|CALC!|FIELD!|BLOCKED!|CONNECT!|UNKNOWN!|GETTING_DATA)$/;
const YES = ['true', 'yes', 'y', '1'];
const NO = ['false', 'no', 'n', '0'];
const word = (text: string): string => text.normalize('NFKC').trim().toLowerCase();
const LONGEST = 60;
const OPTIONS_SAID = 5;
const cut = (text: string): string => (text.length > LONGEST ? `${[...text.slice(0, LONGEST)].slice(0, -1).join('')}…` : text);

type Said = readonly [ImportProblemCode, string];
/** The value of a cell that is not empty, or what is wrong with it. */
type Reader = (cell: Exclude<ImportValue, null>) => { readonly value: ImportValue } | { readonly wrong: Said };

function readerOf(field: ImportField, reading: ImportReading | undefined, msgs: ImportMessages): Reader {
  const wrong = (code: ImportProblemCode, message: string): { readonly wrong: Said } => ({ wrong: [code, message] });
  const { type = 'text' } = field;
  if (type === 'set') {
    const options = (field.options ?? []).map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
    const byWord = new Map([...options.map((o) => [word(o.label), o.value] as const), ...options.map((o) => [word(o.value), o.value] as const)]);
    const labels = options.map((o) => o.label);
    return (cell) => {
      const text = String(cell);
      const value = options.find((o) => o.value === text)?.value ?? byWord.get(word(text));
      return value === undefined ? wrong('option', msgs.option(cut(text), labels.slice(0, OPTIONS_SAID), Math.max(0, labels.length - OPTIONS_SAID))) : { value };
    };
  }
  if (type === 'boolean') {
    const [yes, no] = [new Set([...YES, ...(field.yes ?? [])].map(word)), new Set([...NO, ...(field.no ?? [])].map(word))];
    return (cell) => {
      const text = word(String(cell));
      return yes.has(text) ? { value: true } : no.has(text) ? { value: false } : wrong('boolean', msgs.boolean(cut(String(cell))));
    };
  }
  if (type === 'text') return (cell) => ({ value: typeof cell === 'boolean' ? String(cell).toUpperCase() : String(cell).trim() });
  return (cell) => {
    if (type === 'number' && typeof cell === 'number') return { value: cell };
    const text = String(cell).trim();
    const { ways, asks } = typeof cell === 'string' ? waysOf(type, text) : { ways: {}, asks: false };
    if (asks && reading === undefined) return wrong('reading', msgs.reading(cut(text)));
    const value = reading === undefined ? Object.values(ways)[0] : ways[reading];
    return value === undefined ? (type === 'date' ? wrong('date', msgs.date(cut(text))) : wrong('number', msgs.number(cut(text)))) : { value };
  };
}

/** The check of a plan, with what every row needs made once. */
function checker({ fields, match, readings = {}, messages }: ImportPlan): (row: ImportRow) => CheckedRow {
  const msgs = { ...DEFAULT_IMPORT_MESSAGES, ...messages };
  const parts = fields.map((field) => ({
    field,
    column: Object.hasOwn(match, field.key) ? match[field.key] : undefined,
    read: readerOf(field, Object.hasOwn(readings, field.key) ? readings[field.key] : undefined, msgs),
  }));
  return ({ row, cells }) => {
    const values: [string, ImportValue][] = [];
    const problems: ImportProblem[] = [];
    const report = (key: string, column: number | undefined, [code, message]: Said): void => void problems.push({ row, ...(column !== undefined && { column }), key, code, message });
    for (const { field, column, read } of parts) {
      const cell = column === undefined ? null : (cells[column] ?? null);
      let value: ImportValue = null;
      if (cell === null || isEmpty(cell)) {
        if (field.required) report(field.key, column, ['required', msgs.required]);
      } else if (typeof cell === 'string' && CELL_ERROR.test(cell.trim())) report(field.key, column, ['cell', msgs.cell(cell.trim())]);
      else {
        const made = read(cell);
        if ('wrong' in made) report(field.key, column, made.wrong);
        else value = made.value;
      }
      values.push([field.key, value]);
    }
    // fromEntries makes own properties, so a field named `__proto__` is one like any other.
    const all = Object.fromEntries(values);
    for (const { field, column } of parts) {
      const value = all[field.key] as ImportValue;
      const said = value === null ? null : field.validate?.(value, all);
      if (said) report(field.key, column, ['invalid', said]);
    }
    for (const { key, code } of problems) if (code === 'invalid') all[key] = null;
    return { row, values: all, problems: problems.length < 2 ? problems : parts.flatMap(({ field }) => problems.filter((p) => p.key === field.key)) };
  };
}

/** One row by the plan: after the user changed a cell of it. */
export const checkRow = (row: ImportRow, plan: ImportPlan): CheckedRow => checker(plan)(row);

const SLICE_MS = 16;
const later = (): Promise<void> => new Promise((done) => void setTimeout(done));

export interface CheckRowsOptions {
  /** Called between the slices of the work, and once at the end. */
  readonly onProgress?: (done: number, total: number) => void;
  /** Ends the work, and the promise rejects with its reason: when the user goes back or chooses another file. */
  readonly signal?: { throwIfAborted(): void };
}

/** Every row by the plan, in slices of about 16 ms with room between them, so the page stays in use. */
export async function checkRows(rows: readonly ImportRow[], plan: ImportPlan, { onProgress, signal }: CheckRowsOptions = {}): Promise<readonly CheckedRow[]> {
  signal?.throwIfAborted();
  const check = checker(plan);
  const out: CheckedRow[] = [];
  let until = performance.now() + SLICE_MS;
  for (const row of rows) {
    out.push(check(row));
    if (out.length % 64 || performance.now() < until) continue;
    onProgress?.(out.length, rows.length);
    await later();
    signal?.throwIfAborted();
    until = performance.now() + SLICE_MS;
  }
  onProgress?.(rows.length, rows.length);
  return out;
}
