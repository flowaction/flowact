import type { Id } from '@flowact/data';
import { dateSerial, type Cell, type Sheet, type SheetRange } from '@flowact/export';
import { gridSheet, type SheetCellContext, type SheetOptions } from '@flowact/grid';
import { scaleWidth, ticks } from '@flowact/timeline';
import type { Gantt } from './gantt.ts';
import { DEFAULT_TOTAL_MESSAGES } from './strip-messages.ts';
import { STATE } from './state.ts';
import { formatMinute } from './tasks.ts';

/** A record's row as the `formulas` option gets it. */
interface Line {
  readonly at: number;
  readonly id: Id;
}

/**
 * The Gantt's task grid as a `@flowact/export` sheet for `toXlsx({ sheets: [sheet] })` or `toCsv(sheet.rows)`, as the
 * grid's `gridSheet` writes it: the grid's visible columns in screen order, a bold header row, and every task row in
 * display order (sort, filter, and collapse applied, scrolled out or not) with its tree depth as the outline level.
 * The children of a collapsed summary are left out, as on screen. Name cells hold the screen text (group rows with
 * their dates); a date column's value becomes a date or date-time cell for 'xlsx' and ISO 8601 text for 'csv'; a
 * duration column an `[h]:mm` day fraction of its work minutes for 'xlsx' and its text for 'csv'; any other column with
 * `format`, such as `predecessorColumn`, holds that text. The new-task input row and
 * the rows of children still loading are left out. `options` picks, orders, renames, and formats columns and styles
 * task cells as the `gridSheet` options do; `R` is the record type given to `createGantt`. A separate export, so
 * `createGantt` alone does not carry it.
 */
export function ganttSheet<R>(gantt: Gantt<R>, options: SheetOptions<R> = {}): Sheet {
  if (typeof options !== 'object') throw new TypeError("ganttSheet takes the format in its options: { format: 'csv' }");
  const state = STATE.get(gantt);
  if (!state) throw new TypeError('ganttSheet takes a Gantt that createGantt made');
  const [grid, , store] = state();
  const { rows } = grid.getRows();
  const style = options.style;
  // The grid also styles the input row and loading rows, whose records are not tasks; the callback sees tasks only.
  const tasks = new Set(style ? rows.flatMap((r) => (r.kind === 'record' && store.has(r.id) ? [store.get(r.id)] : [])) : []);
  // The grid's own checks would name gridSheet; checked here first, every error it throws reaches the caller as is.
  const picked = options.columns;
  if (picked?.length === 0) throw new RangeError('ganttSheet: no columns');
  const ids = new Set(grid.getColumnState().columns.map((c) => c.id));
  const unknown = picked?.find((c) => !ids.has(c.id));
  if (unknown) throw new RangeError(`ganttSheet: no column ${JSON.stringify(unknown.id)}`);
  // The rows left out move those below up, and a formula names its row.
  const write = options.formulas as unknown as ((lines: readonly Line[], columns: unknown) => void) | undefined;
  const formulas = (lines: readonly Line[], columns: unknown): void => {
    let gone = 0;
    write!(lines.flatMap((l) => (store.has(l.id) ? [{ ...l, at: l.at - gone }] : (gone++, []))), columns);
  };
  const sheet = gridSheet(grid, {
    ...options,
    ...(style && { style: (c: SheetCellContext<unknown>) => (tasks.has(c.record as R) ? style(c as SheetCellContext<R>) : undefined) }),
    ...(write && { formulas: formulas as unknown as SheetOptions<R>['formulas'] }),
  } as SheetOptions<unknown>);
  // The derived rows come after the band rows, the header row and a summary row at the top.
  const head = sheet.freeze?.rows ?? 1;
  const kept = sheet.rows.filter((_, i) => {
    const row = rows[i - head];
    return row?.kind !== 'record' || store.has(row.id);
  });
  // The filter and the lists reach over every task row, so they lose the rows left out.
  const out = sheet.rows.length - kept.length;
  const shorter = <T extends SheetRange>(range: T): T[] => (range.rows > out ? [{ ...range, rows: range.rows - out }] : []);
  return {
    ...sheet,
    rows: kept,
    ...(sheet.autoFilter && { autoFilter: shorter(sheet.autoFilter)[0]! }),
    ...(sheet.validations && { validations: sheet.validations.flatMap(shorter) }),
  };
}

const DAY = 1440;

/**
 * The totals rows of the Gantt (`GanttOptions.totals`) as a `@flowact/export` sheet to put beside `ganttSheet`, in
 * `toXlsx({ sheets: [ganttSheet(gantt), ganttTotalsSheet(gantt)] })`. One row per period of the zoom the Gantt shows,
 * over its whole scale: the first day and, for a period longer than a day, the last one, then per total its value and,
 * with `need`, what the period needs. A value below that is bold on a tint. Throws for a Gantt without `totals`.
 */
export function ganttTotalsSheet<R>(gantt: Gantt<R>): Sheet {
  const state = STATE.get(gantt)?.();
  const totals = state?.[36];
  if (!totals) throw new TypeError('ganttTotalsSheet takes a Gantt that createGantt made with totals');
  const scale = state![10];
  const msg = { ...DEFAULT_TOTAL_MESSAGES, ...state![31].messages };
  const cells = ticks(scale, 0, scaleWidth(scale)).at(-1)?.cells ?? [];
  const rows = totals.read(cells);
  const whole = cells.every((c) => c.start % DAY === 0 && c.end % DAY === 0);
  const long = whole && cells.some((c) => c.end - c.start > DAY);
  const needs = rows.map((r) => r.cells.some((c) => c.need !== null));
  const date = (t: number): Cell => {
    const iso = formatMinute(t as typeof scale.origin);
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
    const serial = dateSerial({ y, m, d });
    if (serial === null) return whole ? iso.slice(0, 10) : iso;
    return whole ? { y, m, d } : { value: serial + (((t % DAY) + DAY) % DAY) / DAY, style: { format: 'datetime' } };
  };
  const head = [msg.totalFrom, ...(long ? [msg.totalTo] : []), ...rows.flatMap((r, i) => [r.label, ...(needs[i] ? [msg.totalNeed(r.label)] : [])])];
  return {
    name: msg.totals,
    rows: [
      head.map((value): Cell => ({ value, style: { bold: true } })),
      ...cells.map((c, k): Cell[] => [
        date(c.start),
        ...(long ? [date(c.end - DAY)] : []),
        ...rows.flatMap((r, i): Cell[] => {
          const { value, need, short } = r.cells[k]!;
          return [short ? { value, style: { bold: true, fill: '#fee2e2' } } : value, ...(needs[i] ? [need] : [])];
        }),
      ]),
    ],
    columns: head.map((h, i) => ({ width: Math.max(i < (long ? 2 : 1) ? 18 : 12, h.length + 2) })),
    freeze: { rows: 1 },
  };
}
