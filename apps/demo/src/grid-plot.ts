/**
 * Grid to bar plot, vanilla: a recipe on the public APIs of `@flowact/grid` and `createPlot`, with no code of either
 * in the other. Default: the Jira contract fixture's issues (grid-chart-setup.ts). A cell range over the hour columns
 * becomes a bar series per column, a bar per selected issue on a band axis of issue keys in the grid's row order.
 * `selectedSeries` reads the selection; its time column only names a column to leave out of the series.
 * `?view=pivot`: the pivot pages' 10,000 tasks, cost summed by due month and status (grid-pivot-chart-setup.ts), drawn
 * as a bar series per `getPivotSeries()` line, a band per date cell named as the grid names it. The grid's selection,
 * rows, and column state events, and a new pivot through `window.demo.pivot`, set the plot's series and rows.
 */
import { bar, createPlot, type Series } from '@flowact/chart';
import { createGrid, selectedSeries, type Grid, type GridPivot, type PivotPoint } from '@flowact/grid';
import { gridOptions, store, type Issue } from './grid-chart-setup.ts';
import * as pivots from './grid-pivot-chart-setup.ts';

/** The plot's rows and series for what the grid shows now. */
interface Link<R> {
  readonly rows: readonly R[];
  readonly series: readonly Series<R>[];
}

const MONTH = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', timeZone: 'UTC' });
/** A date cell's name as the grid's pivot heads it, for the date units of this page's pivots. */
const CELL: Readonly<Record<string, (wall: number) => string>> = {
  month: (t) => MONTH.format(t),
  quarter: (t) => `Q${Math.floor(new Date(t).getUTCMonth() / 3) + 1} ${new Date(t).getUTCFullYear()}`,
};
const unitOf = (pivot: GridPivot): string => [...pivot.rows, ...pivot.columns].flatMap((l) => (typeof l === 'object' && 'unit' in l ? [l.unit] : []))[0] ?? 'month';
const bars = <R, P = R>(lines: readonly { readonly label: string; value(row: P): number | null }[], of: (row: R) => P): Series<R>[] =>
  lines.map((line) => bar<R>({ value: (row) => line.value(of(row)), label: line.label }));
/** A pivot point with its band name, read when the point is, so the name always follows the pivot that made it. */
interface Cell {
  readonly name: string;
  readonly point: PivotPoint;
}

performance.mark('fs:render-start');
const root = document.getElementById('root') as HTMLElement;
const [gridEl, plotEl] = [document.createElement('div'), document.createElement('div')];
gridEl.className = 'grid';
root.append(gridEl, plotEl);

/** Makes the plot and returns the update the grid's events call. */
function linkPlot<R>(link: () => Link<R>, label: string, x: { readonly label: string; readonly field: (row: R) => string }, y: string): () => void {
  const plot = createPlot<R>(plotEl, { label, x: [x], y: [{ label: y }], series: [] });
  Object.assign(window, { plot });
  return () => {
    const next = link();
    plot.update({ series: next.series, dataset: next.rows });
  };
}

if (new URLSearchParams(location.search).get('view') === 'pivot') {
  let grid: Grid<pivots.Task>;
  let name = CELL.month!;
  const update = linkPlot<Cell>(
    () => {
      const s = grid.getPivotSeries();
      return { rows: s.records.map((point) => ({ name: name(point.time.wall), point })), series: bars(s.series, (c: Cell) => c.point) };
    },
    'Cost by due date',
    { label: 'Due', field: (c) => c.name },
    'Cost',
  );
  const make = (next: GridPivot): void => {
    // The grid may call onRowsChange as it is made, while `grid` still names the one before.
    grid = createGrid(gridEl, { ...pivots.gridOptions, pivot: next, onRowsChange: update });
    name = CELL[unitOf(next)]!;
    update();
  };
  make(pivots.PIVOT);
  const demo: pivots.PivotChartDemo = {
    pivot(next) {
      grid.destroy();
      make(next);
    },
  };
  Object.defineProperty(window, 'grid', { get: () => grid, configurable: true });
  Object.assign(window, { store: pivots.store, demo });
} else {
  const update = linkPlot<Issue>(
    () => {
      const s = selectedSeries(grid, gridOptions, 'created');
      return { rows: s.records, series: bars(s.series, (r: Issue) => r) };
    },
    'Selected cells',
    { label: 'Issue', field: (r) => r.key },
    'Hours',
  );
  const grid: Grid<Issue> = createGrid(gridEl, { ...gridOptions, onSelectionChange: update, onRowsChange: update, onColumnStateChange: update });
  Object.assign(window, { grid, store });
}
performance.mark('fs:first-render');
