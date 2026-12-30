/** Pivot, React: the pivot pages' options through the React wrapper, with `pivot` and `columnState` as props. */
import type { ColumnState, Grid as GridEngine, GridPivot } from '@flowact/grid';
import { Grid } from '@flowact/react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { options, store, type GridPivotDemo, type Task } from './grid-pivot-setup.ts';

let setPivot: (next: GridPivot) => void = () => {};
let setColumnState: (next: ColumnState) => void = () => {};

function App() {
  const [pivot, set] = useState(options.pivot);
  const [columnState, setState] = useState<ColumnState>();
  setPivot = (next) => flushSync(() => set(next));
  setColumnState = (next) => flushSync(() => setState(next));
  return <Grid<Task> {...options} pivot={pivot} {...(columnState && { columnState })} ref={(g: GridEngine<Task> | null) => void (g && Object.assign(window, { grid: g }))} />;
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
performance.mark('fs:first-render');

const demo: GridPivotDemo = { pivot: (next) => setPivot(next), columnState: (next) => setColumnState(next) };
Object.assign(window, { store, demo });
