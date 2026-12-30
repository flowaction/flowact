/** Grid to chart, React: the grid's selection callbacks set the chart's `data` prop. */
import type { Chart as ChartEngine } from '@flowact/chart';
import type { Grid as GridEngine } from '@flowact/grid';
import { Chart, Grid } from '@flowact/react';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { chartOptions, gridOptions, link, store, type Issue } from './grid-chart-setup.ts';

function App() {
  const grid = useRef<GridEngine<Issue> | null>(null);
  const [data, setData] = useState(chartOptions.data);
  const update = (): void => void (grid.current && setData(link(grid.current)));
  return (
    <>
      <div className="grid">
        <Grid<Issue> {...gridOptions} onSelectionChange={update} onRowsChange={update} onColumnStateChange={update} ref={(g: GridEngine<Issue> | null) => void ((grid.current = g) && Object.assign(window, { grid: g }))} />
      </div>
      <Chart<Issue> {...chartOptions} data={data} ref={(c: ChartEngine<Issue> | null) => void (c && Object.assign(window, { chart: c }))} />
    </>
  );
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
performance.mark('fs:first-render');
Object.assign(window, { store });
