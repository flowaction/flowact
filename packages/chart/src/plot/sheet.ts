import type { Cell, Sheet, SheetImage } from '@flowact/export';
import type { TableValue } from '../parts/tables.ts';
import { timeCell } from '../parts/time-cell.ts';
import type { Plot } from './plot.ts';
import { PLOT_STATE, type PlotState } from './state.ts';

const BOLD = { bold: true } as const;

const cellOf = (v: TableValue): Cell => (v !== null && typeof v === 'object' ? timeCell(v.time) : v);

/**
 * The plot's data tables as a `@flowact/export` sheet for `toXlsx`: the tables its table alternative lists now, each
 * under a bold head row. A number is a number cell with its stored digits, a time a date cell (a date-time cell off
 * midnight), a category or name text, and no value an empty cell. One table is the sheet with its head row frozen;
 * several follow each other, each after an empty row and a bold caption row. `image`, such as a `toPng` of
 * `plotScene(plot, options)` made by the caller in the browser, goes right of the tables at the second row, named by
 * the plot's image name unless it has its own `alt`. Reads no DOM. A separate export, so `createPlot` alone does not
 * carry it.
 */
export function plotSheet<R>(plot: Plot<R>, image?: Omit<SheetImage, 'row' | 'col'>): Sheet {
  const state = PLOT_STATE.get(plot);
  if (!state) throw new TypeError('plotSheet takes a plot made by createPlot');
  return stateSheet(state(), image);
}

/** `plotSheet` of a plot's state. */
export function stateSheet(state: PlotState, image?: Omit<SheetImage, 'row' | 'col'>): Sheet {
  const tables = state.tables();
  const one = tables.length === 1;
  const rows: Cell[][] = [];
  for (const { caption, rows: { head, length }, values } of tables) {
    if (!one && rows.length > 0) rows.push([]);
    if (!one) rows.push([{ value: caption, style: BOLD }]);
    rows.push(head.map((h) => ({ value: h, style: BOLD })));
    for (let i = 0; i < length; i++) rows.push(values(i).map(cellOf));
  }
  const width = Math.max(0, ...tables.map((t) => t.rows.head.length));
  return {
    name: state.name,
    rows,
    columns: [{ width: 24 }],
    ...(one && { freeze: { rows: 1 } }),
    ...(image && { images: [{ alt: state.summary, ...image, row: 1, col: width + 1 }] }),
  };
}
