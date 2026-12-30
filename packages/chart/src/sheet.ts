import type { Cell, Sheet, SheetImage } from '@flowact/export';
import type { Chart } from './chart.ts';
import { timeCell } from './parts/time-cell.ts';
import { STATE } from './state.ts';

/**
 * The chart's data table as a `@flowact/export` sheet for `toXlsx`: the rows its table alternative lists now, in the
 * range the screen shows, under a bold head row of the table's column heads. A row's first cell is its time as a date
 * cell (a date-time cell off midnight; a bucket's is its first day), or a histogram bin's text; then each series' value
 * as a number, empty where the table writes no value. `image`, such as a `toPng` of `chartScene(chart)` made by the
 * caller, goes right of the table below its frozen head row, named by the chart's image name unless it has its own
 * `alt`. A separate export, so `createChart` alone does not carry it.
 */
export function chartSheet<R>(chart: Chart<R>, image?: Omit<SheetImage, 'row' | 'col'>): Sheet {
  const state = STATE.get(chart);
  if (!state) throw new TypeError('chartSheet takes a chart made by createChart');
  const [layerOf, , , name, , , , svg] = state();
  const layer = layerOf();
  const points = layer.points();
  const time = points.at ?? points.key;
  const rows: Cell[][] = points.head.length === 0 ? [] : [points.head.map((h) => ({ value: h, style: { bold: true } }))];
  for (let i = 0; i < points.length; i++) rows.push([time ? timeCell(time(i)) : points.row(i)[0]!, ...(points.values?.(i) ?? [])]);
  return {
    name,
    rows,
    columns: [{ width: 24 }],
    freeze: { rows: 1 },
    ...(image && { images: [{ alt: svg.getAttribute('aria-label') ?? layer.summary, ...image, row: 1, col: points.head.length + 1 }] }),
  };
}
