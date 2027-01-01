import type { Sheet, SheetRange } from '@flowact/export';
import { gridSheet, type SheetCellContext, type SheetOptions } from '@flowact/grid';
import type { Gantt } from './gantt.ts';
import { STATE } from './state.ts';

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
  const sheet = gridSheet(grid, (style ? { ...options, style: (c) => (tasks.has(c.record) ? style(c as SheetCellContext<R>) : undefined) } : options) as SheetOptions<unknown>);
  // Sheet row i + 1 is derived row i, after the header row; a summary row comes after the last.
  const kept = sheet.rows.filter((_, i) => {
    const row = rows[i - 1];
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
