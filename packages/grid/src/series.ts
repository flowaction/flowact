/**
 * The cells of a Grid's range selection as series over time, for a chart to draw. Built only from the grid's public
 * reads, so it can sit outside `createGrid`, and shaped as plain data, so neither the grid nor the chart imports the
 * other: `@flowact/chart` takes it as `{ kind: 'values', ...selectedSeries(...) }`.
 */
import type { Id, RowSource } from '@flowact/data';
import type { TimeField } from '@flowact/time';
import { resolveColumn, timeOf, type ColumnDef } from './columns.ts';
import type { Grid } from './grid.ts';
import { coveredIn } from './span.ts';
import { STATE } from './state.ts';

export interface SelectedSeries<R> {
  /** The records with a selected cell shown in a number column, in display order. */
  readonly records: readonly R[];
  /** Each record's time in the `time` column. */
  readonly time: Pick<TimeField<R>, 'read'>;
  /** One series a shown number column with a selected cell, in display column order; with every one filtered out, no points. */
  readonly series: readonly SelectedLine<R>[];
}

export interface SelectedLine<R> {
  /** The column's header. */
  readonly label: string;
  /** The record's cell in this column when it is selected and holds a number, else null. */
  value(record: R): number | null;
}

/**
 * The cells of `grid`'s range selection, shown now, as series over the time in column `time`: a series for each
 * selected `'number'` column (a `duration` column counts, in minutes) and a point for each selected cell of it that
 * holds a number. Like copy, it takes only shown cells: a record the filter hides or a hidden column has none, and the
 * range keeps them for when they show again. A column whose selected cells the filter all hides stays a series of no
 * points, so a chart keeps each later series in its color slot. Rows a sort moves keep their cells, so the points stay.
 * `time` is a column with a `time` field or of type `'date'`; it need not be selected. Call it again on
 * `onSelectionChange`, `onRowsChange` and `onColumnStateChange`. `options` gives the grid's `source` and `columns`.
 */
export function selectedSeries<R>(
  grid: Pick<Grid<R>, 'getRows' | 'getSelection' | 'getColumnState'>,
  options: { readonly source: RowSource<R>; readonly columns: readonly ColumnDef<R>[] },
  time: string,
): SelectedSeries<R> {
  const defs = new Map(options.columns.map((c) => [c.id, c]));
  const x = defs.get(time);
  if (!x || !(x.time || x.type === 'date')) throw new RangeError(`selectedSeries needs a time or date column: "${time}"`);
  const read = x.value;
  const field: Pick<TimeField<R>, 'read'> = x.time ?? {
    read: (r) => {
      const v = read?.(r) ?? null;
      return typeof v === 'string' ? timeOf(v) : v === null ? null : undefined;
    },
  };
  const rows = grid.getRows();
  const { ranges } = grid.getSelection();
  const lay = STATE.get(grid)?.()[1];
  const records = new Map<Id, R>();
  const series = grid
    .getColumnState()
    .columns.filter((c) => !c.hidden && c.id !== time)
    .flatMap(({ id }): SelectedLine<R>[] => {
      const def = defs.get(id);
      if (!def || !(def.duration || def.type === 'number')) return [];
      const selected = ranges.flatMap((r) => (r.cols.includes(id) ? r.rows : []));
      if (selected.length === 0) return [];
      const ids = selected.filter((row) => rows.indexOf(row) >= 0);
      const { value } = resolveColumn(def, 'UTC');
      const values = new Map<R, number>();
      for (const row of ids) {
        const r = options.source.get(row);
        // A copy has nothing where a wider cell covers this one.
        if (r === undefined || (lay && coveredIn(lay, r, id))) continue;
        records.set(row, r);
        const v = value(r);
        if (typeof v === 'number') values.set(r, v);
      }
      return [{ label: def.header, value: (r) => values.get(r) ?? null }];
    });
  return { records: [...records].sort(([a], [b]) => rows.indexOf(a) - rows.indexOf(b)).map(([, r]) => r), time: field, series };
}
