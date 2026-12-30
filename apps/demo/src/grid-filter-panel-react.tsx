/** The filter tree panel, React: the panel and the grid share one `where` state. */
import { FilterPanel, Grid } from '@flowact/react';
import type { FilterNode, Grid as GridEngine } from '@flowact/grid';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { options, server, store, whereState, type GridFilterPanelDemo, type Item } from './grid-range-setup.ts';
import { LOCALE } from './messages.ts';

let current: FilterNode | undefined;
let set: (next: FilterNode | undefined) => void = () => {};

function App() {
  const [where, setWhere] = useState<FilterNode>();
  current = where;
  set = (next) => flushSync(() => setWhere(next));
  return (
    <>
      <FilterPanel<Item> columns={options.columns} support={options.support} {...(where && { where })} onWhereChange={setWhere} />
      <Grid<Item> {...options} {...LOCALE} columnState={whereState(where)} ref={(g: GridEngine<Item> | null) => void (g && Object.assign(window, { grid: g }))} />
    </>
  );
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('app') as HTMLElement);
flushSync(() => root.render(<App />));
performance.mark('fs:first-render');

const demo: GridFilterPanelDemo = { current: () => current, set: (next) => set(next) };
Object.assign(window, { store, server, demo });
