/**
 * The pivot to chart pages' grid, chart, and link. The vanilla page and its React, Vue, Angular, and Svelte pages
 * (`grid-pivot-chart.html`, `grid-pivot-chart-<fw>.html`) show the same pivot from this module: the pivot pages' 10,000
 * tasks, their cost summed by due month and status, and under it a chart with a line per status and one for the total,
 * a point per month. Each page passes `link(grid)`, the grid's `getPivotSeries()`, to the chart's `data` on the grid's
 * `onRowsChange` and after a new `pivot` makes the grid again. The grid has no chart code and the chart no grid code.
 */
import type { ChartOptions, ValueData } from '@flowact/chart';
import type { Grid, GridOptions, GridPivot, PivotPoint } from '@flowact/grid';
import { options, store, type Task } from './grid-pivot-setup.ts';

export { store, type Task };

export const PIVOT: GridPivot = { rows: [{ column: 'due', unit: 'month' }], columns: ['status'], values: [{ column: 'cost', fn: 'sum' }] };

export const gridOptions = { ...options, pivot: PIVOT, headerFilters: true, label: 'Cost by due month and status' } satisfies GridOptions<Task>;

/** The chart's data for the pivot the grid shows now. */
export const link = (grid: Grid<Task>): ValueData<PivotPoint> => ({ kind: 'values', ...grid.getPivotSeries() });

export const chartOptions = {
  data: { kind: 'values', records: [], time: { read: () => null }, series: [] } as ValueData<PivotPoint>,
  label: 'Cost by due month',
  today: false,
} satisfies ChartOptions<PivotPoint>;

export interface PivotChartDemo {
  /** Shows another pivot: a new grid, then its series on the chart. */
  pivot(next: GridPivot): void;
}
