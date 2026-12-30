/** Pivot to chart, vanilla: each grid the page makes, and its rows events, set the chart's data. */
import { createChart } from '@flowact/chart';
import { createGrid, type Grid, type GridPivot } from '@flowact/grid';
import { chartOptions, gridOptions, link, PIVOT, store, type PivotChartDemo, type Task } from './grid-pivot-chart-setup.ts';

performance.mark('fs:render-start');
const root = document.getElementById('root') as HTMLElement;
const [gridEl, chartEl] = [document.createElement('div'), document.createElement('div')];
gridEl.className = 'grid';
root.append(gridEl, chartEl);
const chart = createChart(chartEl, chartOptions);
let grid: Grid<Task>;
const update = (): void => chart.setData(link(grid));
const make = (pivot: GridPivot): void => {
  grid = createGrid(gridEl, { ...gridOptions, pivot, onRowsChange: update });
  update();
};
make(PIVOT);
performance.mark('fs:first-render');

const demo: PivotChartDemo = {
  pivot(next) {
    grid.destroy();
    make(next);
  },
};
Object.defineProperty(window, 'grid', { get: () => grid, configurable: true });
Object.assign(window, { chart, store, demo });
