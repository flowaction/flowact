/** Pivot to chart, React: the grid's `ref`, called again for the grid a new `pivot` makes, and `onRowsChange` set the chart's `data` prop. */
import type { Chart as ChartEngine } from '@flowact/chart';
import type { Grid as GridEngine, GridPivot, PivotPoint } from '@flowact/grid';
import { Chart, Grid } from '@flowact/react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { chartOptions, gridOptions, link, PIVOT, store, type PivotChartDemo, type Task } from './grid-pivot-chart-setup.ts';

let engine: GridEngine<Task> | null = null;
let setData: (next: typeof chartOptions.data) => void = () => {};
let setPivot: (next: GridPivot) => void = () => {};
const update = (): void => void (engine && setData(link(engine)));
// Module-level, so React calls it only when the grid changes, not on every render.
const onGrid = (g: GridEngine<Task> | null): void => {
  engine = g;
  if (g) update();
};
const onChart = (c: ChartEngine<PivotPoint> | null): void => void (c && Object.assign(window, { chart: c }));

function App() {
  const [pivot, set] = useState(PIVOT);
  const [data, setState] = useState(chartOptions.data);
  setData = setState;
  setPivot = (next) => flushSync(() => set(next));
  return (
    <>
      <div className="grid">
        <Grid<Task> {...gridOptions} pivot={pivot} onRowsChange={update} ref={onGrid} />
      </div>
      <Chart<PivotPoint> {...chartOptions} data={data} ref={onChart} />
    </>
  );
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
performance.mark('fs:first-render');

const demo: PivotChartDemo = { pivot: (next) => setPivot(next) };
Object.defineProperty(window, 'grid', { get: () => engine, configurable: true });
Object.assign(window, { store, demo });
