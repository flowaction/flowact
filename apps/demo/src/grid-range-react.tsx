/** Grid range mode, React: the vanilla range page's server and options through the React wrapper. */
import type { QuerySupport } from '@flowact/data';
import type { Grid as GridEngine } from '@flowact/grid';
import { Grid } from '@flowact/react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { connection, options, server, store, support as initial, type GridRangeDemo, type Item } from './grid-range-setup.ts';

let setSupport: (next: QuerySupport) => void = () => {};

function App() {
  const [support, set] = useState(initial);
  setSupport = (next) => flushSync(() => set(next));
  return <Grid<Item> {...options} support={support} ref={(g: GridEngine<Item> | null) => void (g && Object.assign(window, { grid: g }))} />;
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
performance.mark('fs:first-render');

const demo: GridRangeDemo = { support: (next) => setSupport(next) };
Object.assign(window, { store, connection, server, demo });
