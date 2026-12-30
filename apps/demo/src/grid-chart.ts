/**
 * Grid to chart, vanilla: the grid's selection events set the chart's data. `?zoom` and `?brush` turn on the chart's zoom
 * and brush, whose selections go to `window.brushes`. `?ranges` adds the range buttons Oct 5 to 7 and Oct 2 to 4.
 * `?selected` starts with every hour cell selected. `?dir=rtl` puts `dir="rtl"` on the root before the grid and the chart are made.
 */
import { createChart, type ChartRange } from '@flowact/chart';
import { createGrid, type Grid } from '@flowact/grid';
import type { WallRange, WallTime } from '@flowact/recurrence';
import { chartOptions, gridOptions, link, store, type Issue } from './grid-chart-setup.ts';

const params = new URLSearchParams(location.search);
const wall = (day: string): WallTime => Date.parse(`${day}T00:00Z`) as WallTime;
const ranges: readonly ChartRange[] = [
  { from: wall('2026-10-05'), to: wall('2026-10-08'), label: 'Oct 5 to 7' },
  { from: wall('2026-10-02'), to: wall('2026-10-05'), label: 'Oct 2 to 4' },
];
const brushes: (WallRange | null)[] = [];

performance.mark('fs:render-start');
const root = document.getElementById('root') as HTMLElement;
if (params.get('dir') === 'rtl') root.dir = 'rtl';
const [gridEl, chartEl] = [document.createElement('div'), document.createElement('div')];
gridEl.className = 'grid';
root.append(gridEl, chartEl);
const chart = createChart(chartEl, {
  ...chartOptions,
  zoom: params.has('zoom'),
  brush: params.has('brush'),
  onBrush: (r) => brushes.push(r),
  rangeButtons: params.has('ranges') ? ranges : [],
});
const update = (): void => chart.setData(link(grid));
const grid: Grid<Issue> = createGrid(gridEl, { ...gridOptions, onSelectionChange: update, onRowsChange: update, onColumnStateChange: update });
if (params.has('selected')) {
  grid.setSelection({ rows: [], anchor: null, ranges: [{ rows: store.ids(), cols: ['estimate', 'spent', 'remaining'] }] });
  update(); // `setSelection` calls no event.
}
performance.mark('fs:first-render');

Object.assign(window, { grid, chart, store, brushes });
