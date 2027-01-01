/**
 * Selection as data: selected record ids for row selection, and cell ranges as record ids times
 * column ids. Ids, not display positions, so a selection keeps meaning the same records and
 * columns through sorting, filtering, and column moves. Display positions come in only as lookup
 * functions when a range is drawn, copied, or extended.
 */
import type { Id, Row, Scalar, ServerQuery } from '@flowact/data';
import type { SelectionChange } from '@flowact/dom';
import type { LocalRead } from './columns.ts';
import { DEFAULT_MESSAGES, type GridMessages } from './messages.ts';

/**
 * Every pairing of `rows` and `cols`. Both lists run from the anchor cell toward the far corner in
 * the display order the range was made in, so `rows[0]`, `cols[0]` is the anchor and the last
 * entries are the far corner. After a sort or column move the same cells stay selected even when
 * they are no longer next to each other.
 */
export interface CellRange {
  readonly rows: readonly Id[];
  readonly cols: readonly string[];
}

/** `ids` are the selected records, row selection, as the other views report them. */
export interface GridSelection extends SelectionChange {
  /** The record a Shift range of rows extends from. */
  readonly anchor: Id | null;
  /** Cell ranges. The last one is active: Shift extends it and the fill handle sits on it. */
  readonly ranges: readonly CellRange[];
  /** Never set: the field is here so `if (selection.all)` tells the two selections apart. */
  readonly all?: undefined;
}

/**
 * Row selection as a query: every record the server answers for `query`, less the records in `except`, however few
 * of them the grid has received. A grid in range mode reports it in place of `ids` once the app sets
 * `selectAll: 'query'`; without that it never appears. It has no `ids`, so code written for the id list stops at
 * the type, or at `undefined`, rather than reading an empty or a half-received selection as the user's answer.
 */
export interface GridQuerySelection {
  readonly all: {
    /** The server query in force, as `RowRequest.query` carries it: what the app sends the server to act on the rows. */
    readonly query: ServerQuery;
    /**
     * Records the user took out of the selection. A record the source keeps out of row selection
     * (`GridSource.selectable`) is never in here: the grid draws and counts out the ones this query has sent it, and
     * the server leaves such records out of what it acts on, as it does for the rows the grid never saw.
     */
    readonly except: readonly Id[];
  };
  readonly anchor: Id | null;
  readonly ranges: readonly CellRange[];
  /** Never set: the selection is the query, which the grid cannot write as an id list. */
  readonly ids?: undefined;
}

export const EMPTY_SELECTION: GridSelection = { ids: [], anchor: null, ranges: [] };

/** What an app may set: a selection the grid reported, or the ids of the rows to select, as the other views take. */
export type GridSelectionInput = readonly Id[] | GridSelection | GridQuerySelection;

/** `input` as a selection. One saved before 0.5 holds its ids in `rows`. */
export function selectionOf(input: GridSelectionInput): GridSelection | GridQuerySelection {
  if ('length' in input) return { ids: input, anchor: input.at(-1) ?? null, ranges: [] };
  if (input.all || input.ids) return input;
  const { rows, ...rest } = input as GridSelection & { readonly rows?: readonly Id[] };
  return { ...rest, ids: rows ?? [] };
}

/** Takes the record out of a query selection, or puts it back when it was out. The record becomes the row anchor. */
export function flipExcept(sel: GridQuerySelection, id: Id): GridQuerySelection {
  const out = sel.all.except.includes(id);
  const except = out ? sel.all.except.filter((x) => x !== id) : [...sel.all.except, id];
  return { ...sel, all: { ...sel.all, except }, anchor: id };
}

/** Display position lookups; -1 means not shown (filtered out, collapsed, hidden, or gone). */
export interface Positions {
  readonly row: (id: Id) => number;
  readonly col: (id: string) => number;
}

/** A display-space rectangle, inclusive bounds. */
export interface Rect {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** Items from index `from` to `to` inclusive, walking in that direction. */
function walk<T>(items: readonly T[], from: number, to: number): T[] {
  const out: T[] = [];
  const step = to >= from ? 1 : -1;
  for (let i = from; i !== to + step; i += step) out.push(items[i] as T);
  return out;
}

/** Record ids of the display rows `from`..`to` (inclusive, in that direction), group rows skipped. */
export function recordsBetween(rows: readonly Row[], from: number, to: number): Id[] {
  return walk(rows, from, to).flatMap((r) => (r?.kind === 'record' ? [r.id] : []));
}

/** The range spanning two display cells; `skip` drops columns a range never holds (the grid's own). Null when nothing is left. */
export function rangeBetween(rows: readonly Row[], cols: readonly string[], from: { row: number; col: number }, to: { row: number; col: number }, skip?: ReadonlySet<string | undefined>): CellRange | null {
  const r = recordsBetween(rows, from.row, to.row);
  const c = walk(cols, from.col, to.col).filter((id) => !skip?.has(id));
  return r.length && c.length ? { rows: r, cols: c } : null;
}

const same = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

export function selectOnly(sel: GridSelection, id: Id): GridSelection {
  return sel.anchor === id && same(sel.ids, [id]) ? sel : { ...sel, ids: [id], anchor: id };
}

export function toggleRow(sel: GridSelection, id: Id): GridSelection {
  const ids = sel.ids.includes(id) ? sel.ids.filter((x) => x !== id) : [...sel.ids, id];
  return { ...sel, ids, anchor: id };
}

/** Selects `span` (a Shift range), replacing the selected rows unless `add`. The anchor stays. */
export function extendRows(sel: GridSelection, span: readonly Id[], add: boolean): GridSelection {
  const ids = add ? [...new Set([...sel.ids, ...span])] : [...span];
  return same(ids, sel.ids) ? sel : { ...sel, ids };
}

/** Selects or clears every id in `list` (the header checkbox), leaving other rows as they are. */
export function setRows(sel: GridSelection, list: readonly Id[], on: boolean): GridSelection {
  const set = new Set(list);
  const ids = on ? [...new Set([...sel.ids, ...list])] : sel.ids.filter((id) => !set.has(id));
  return same(ids, sel.ids) ? sel : { ...sel, ids };
}

/** Replaces the active range, or adds `range` as a new one when `add`. */
export function putRange(sel: GridSelection, range: CellRange, add: boolean): GridSelection {
  return { ...sel, ranges: add ? [...sel.ranges, range] : [...sel.ranges.slice(0, -1), range] };
}

/**
 * Takes one cell out of every range that holds it. A range splits into the same columns without
 * that record, and that record with the other columns, so every piece stays a rows-by-columns
 * product and no other cell changes.
 */
export function deselectCell(sel: GridSelection, row: Id, col: string): GridSelection {
  const ranges = sel.ranges.flatMap((r): CellRange[] => {
    if (!r.rows.includes(row) || !r.cols.includes(col)) return [r];
    const rows = r.rows.filter((x) => x !== row);
    const cols = r.cols.filter((x) => x !== col);
    return [...(rows.length ? [{ rows, cols: r.cols }] : []), ...(cols.length ? [{ rows: [row], cols }] : [])];
  });
  return { ...sel, ranges };
}

export function clearRanges(sel: GridSelection): GridSelection {
  return sel.ranges.length ? { ...sel, ranges: [] } : sel;
}

/**
 * Drops records that no longer exist and columns no longer defined. A range keeps its other cells
 * and disappears once it has no rows or no columns left; the row anchor clears when its record goes.
 * Records that are only filtered out or collapsed, and hidden columns, stay: they come back with
 * the filter or column. Returns `sel` itself when nothing was dropped.
 */
export function clipSelection(sel: GridSelection, hasRow: (id: Id) => boolean, hasCol: (id: string) => boolean): GridSelection {
  let changed = false;
  const keep = <T>(xs: readonly T[], has: (x: T) => boolean): readonly T[] => {
    const out = xs.filter(has);
    if (out.length === xs.length) return xs;
    changed = true;
    return out;
  };
  const ids = keep(sel.ids, hasRow);
  const anchor = sel.anchor !== null && !hasRow(sel.anchor) ? null : sel.anchor;
  const ranges: CellRange[] = [];
  for (const r of sel.ranges) {
    const next = { rows: keep(r.rows, hasRow), cols: keep(r.cols, hasCol) };
    if (!next.rows.length || !next.cols.length) changed = true;
    else ranges.push(next.rows === r.rows && next.cols === r.cols ? r : next);
  }
  return changed || anchor !== sel.anchor ? { ids, anchor, ranges } : sel;
}

/** Shown positions of `ids`, ascending. */
function shown<T>(ids: Iterable<T>, at: (id: T) => number): number[] {
  const out: number[] = [];
  for (const id of ids) {
    const i = at(id);
    if (i >= 0) out.push(i);
  }
  return out.sort((a, b) => a - b);
}

/** Bounding rectangle of the range's shown cells, and whether those cells fill it. Null when none is shown. */
export function rectOf(range: CellRange, at: Positions): (Rect & { readonly solid: boolean }) | null {
  const r = shown(range.rows, at.row);
  const c = shown(new Set(range.cols), at.col);
  if (!r.length || !c.length) return null;
  const top = r[0] as number;
  const bottom = r.at(-1) as number;
  const left = c[0] as number;
  const right = c.at(-1) as number;
  return { top, bottom, left, right, solid: bottom - top + 1 === new Set(r).size && right - left + 1 === c.length };
}

/**
 * The cells a copy takes, as shown rows and columns in display order. One range copies its shown
 * cells with gaps closed up. Several ranges follow Excel's rule for copying a multiple selection:
 * they must line up into one block, so every pairing of their combined rows and combined columns
 * has to be selected (ranges on the same rows side by side, or on the same columns stacked).
 * Otherwise null, and nothing is copied.
 */
export function copyBlock(ranges: readonly CellRange[], at: Positions): { rows: Id[]; cols: string[] } | null {
  const byRow = new Map<Id, number>();
  const byCol = new Map<string, number>();
  for (const r of ranges) {
    for (const id of r.rows) if (!byRow.has(id)) byRow.set(id, at.row(id));
    for (const id of r.cols) if (!byCol.has(id)) byCol.set(id, at.col(id));
  }
  const order = <K>(m: Map<K, number>): K[] => [...m].filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1]).map(([k]) => k);
  const rows = order(byRow);
  const cols = order(byCol);
  if (!rows.length || !cols.length) return null;
  if (ranges.length > 1) {
    const sets = ranges.map((r) => ({ rows: new Set(r.rows), cols: new Set(r.cols) }));
    for (const row of rows) for (const col of cols) if (!sets.some((s) => s.rows.has(row) && s.cols.has(col))) return null;
  }
  return { rows, cols };
}

const quote = (s: string): string => (/[\t\n\r"]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);

/** Tab-separated lines, CRLF-free; a value with a tab, line break, or quote is quoted the way spreadsheets do. */
export function toTsv(cells: readonly (readonly string[])[]): string {
  return cells.map((row) => row.map(quote).join('\t')).join('\n');
}

const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => `&${({ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' } as Record<string, string>)[c]};`);

export function toHtml(cells: readonly (readonly string[])[]): string {
  return `<table>${cells.map((row) => `<tr>${row.map((v) => `<td>${escapeHtml(v)}</td>`).join('')}</tr>`).join('')}</table>`;
}

/**
 * Parses spreadsheet clipboard text: tabs split cells, line breaks (LF or CRLF) split rows, a
 * field that starts with a quote runs to its closing quote with `""` as a literal quote. One
 * trailing line break is dropped, as spreadsheets add it.
 */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let i = 0;
  const end = text.endsWith('\r\n') ? text.length - 2 : text.endsWith('\n') ? text.length - 1 : text.length;
  for (;;) {
    let field = '';
    if (text[i] === '"') {
      i++;
      for (; i < end; i++) {
        if (text[i] !== '"') field += text[i];
        else if (text[i + 1] === '"') field += text[i++];
        else break;
      }
      i++;
      while (i < end && text[i] !== '\t' && text[i] !== '\n' && text[i] !== '\r') field += text[i++];
    } else {
      while (i < end && text[i] !== '\t' && text[i] !== '\n' && text[i] !== '\r') field += text[i++];
    }
    row.push(field);
    if (i >= end) break;
    if (text[i] === '\t') {
      i++;
      continue;
    }
    i += text[i] === '\r' && text[i + 1] === '\n' ? 2 : 1;
    rows.push(row);
    row = [];
  }
  rows.push(row);
  return rows;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Sign, digits with at most one dot, exponent: what a user types as a number. `Number` alone also takes 0x10, 0b1, and 0o7. */
const DECIMAL = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
const DAY_MS = 86_400_000;
// From the parts, not Date.parse: WebKit parses a day past the month's end, such as 2026-02-30, as NaN, which
// toISOString throws on; the parts roll over to a day the round trip check refuses.
const dayNumber = (s: string): number => {
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  return new Date(0).setUTCFullYear(y, m - 1, d) / DAY_MS;
};

/**
 * Default paste and editor conversion by column type. Empty text clears the cell. With `read`, a number or a day the
 * grid's locale writes (`1,234`, `12/25/2026`) is taken as well as the plain decimal and the ISO day, so text copied
 * from a cell that shows it that way comes back; text of any other shape is refused, never guessed at.
 */
export function parseByType(type: 'text' | 'number' | 'date' | 'set', text: string, msgs: Pick<GridMessages, 'notNumber' | 'notDate'> = DEFAULT_MESSAGES, read?: LocalRead): Scalar | Error {
  const s = text.trim();
  if (type === 'number') {
    if (s === '') return null;
    const n = DECIMAL.test(s) ? Number(s) : (read?.number(s) ?? Number.NaN);
    return Number.isFinite(n) ? n : new Error(msgs.notNumber(text));
  }
  if (type === 'date') {
    if (s === '') return null;
    const day = ISO_DAY.test(s) ? s : read?.day(s);
    return day !== undefined && new Date(dayNumber(day) * DAY_MS).toISOString().slice(0, 10) === day ? day : new Error(msgs.notDate(text));
  }
  return text;
}

/** Least-squares line through (0, ys[0]), (1, ys[1]), ...; Excel's linear trend for a fill series. */
function trend(ys: readonly number[]): (x: number) => number {
  const n = ys.length;
  const mx = (n - 1) / 2;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  ys.forEach((y, x) => {
    num += (x - mx) * (y - my);
    den += (x - mx) ** 2;
  });
  const slope = num / den;
  return (x) => my + slope * (x - mx);
}

/** Rounds away binary noise such as 0.30000000000000004. */
const tidy = (v: number): number => Number.parseFloat(v.toPrecision(12));

/**
 * The `count` values a fill handle drag writes after `source`. Two or more numbers extend their
 * linear trend; two or more YYYY-MM-DD dates extend it in whole days; anything else, or a single
 * value, repeats the source in order.
 */
export function fillValues(source: readonly Scalar[], count: number): Scalar[] {
  const n = source.length;
  const at = (k: number): number => n + k;
  if (n >= 2 && source.every((v) => typeof v === 'number')) {
    const f = trend(source as number[]);
    return Array.from({ length: count }, (_, k) => tidy(f(at(k))));
  }
  if (n >= 2 && source.every((v) => typeof v === 'string' && ISO_DAY.test(v))) {
    const f = trend((source as string[]).map(dayNumber));
    return Array.from({ length: count }, (_, k) => new Date(Math.round(f(at(k))) * DAY_MS).toISOString().slice(0, 10));
  }
  return Array.from({ length: count }, (_, k) => source[k % n] ?? null);
}
