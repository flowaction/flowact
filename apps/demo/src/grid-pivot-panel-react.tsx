/** Pivot with its settings panel, React: the panel and the grid share `pivot` and `columnState` state. */
import type { ColumnState, Grid as GridEngine, GridPivot } from '@flowact/grid';
import { Grid, PivotPanel } from '@flowact/react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { LOCALE } from './messages.ts';
import { moreValues, options, store, type GridPivotPanelDemo, type Task } from './grid-pivot-setup.ts';

let current: GridPivot = options.pivot;

function App() {
  const [pivot, setPivot] = useState<GridPivot>(options.pivot);
  const [columnState, setColumnState] = useState<ColumnState>();
  current = pivot;
  return (
    <>
      <PivotPanel<Task> columns={options.columns} pivot={pivot} moreValues={moreValues} onPivotChange={setPivot} {...(columnState && { columnState })} onColumnStateChange={setColumnState} {...LOCALE} />
      <Grid<Task> {...options} pivot={pivot} {...(columnState && { columnState })} onColumnStateChange={setColumnState} ref={(g: GridEngine<Task> | null) => void (g && Object.assign(window, { grid: g }))} />
    </>
  );
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('app') as HTMLElement);
flushSync(() => root.render(<App />));
performance.mark('fs:first-render');

const demo: GridPivotPanelDemo = { current: () => current };
Object.assign(window, { store, demo });
