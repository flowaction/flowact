/** The column panel, React: the panel and the grid share one `columnState`. */
import type { ColumnState, Grid as GridEngine } from '@flowact/grid';
import { ColumnPanel, Grid } from '@flowact/react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { options, panelOptions, saved, store, type GridColumnPanelDemo, type Order } from './grid-column-panel-setup.ts';

let current: ColumnState | undefined;
let set: (next: ColumnState) => void = () => {};

function App() {
  const [state, setState] = useState(saved);
  current = state;
  set = (next) => flushSync(() => setState(next));
  const shared = { ...(state && { columnState: state }), onColumnStateChange: setState };
  return (
    <>
      <ColumnPanel<Order> {...panelOptions} {...shared} />
      <Grid<Order> {...options} {...shared} ref={(g: GridEngine<Order> | null) => void (g && Object.assign(window, { grid: g }))} />
    </>
  );
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('app') as HTMLElement);
flushSync(() => root.render(<App />));
performance.mark('fs:first-render');

const demo: GridColumnPanelDemo = { current: () => current, set: (next) => set(next) };
Object.assign(window, { store, demo });
