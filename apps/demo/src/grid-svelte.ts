/**
 * Grid demo, Svelte: the grid page's scenario with Region cells from a snippet and a Svelte editor on
 * Name, both reading a context value set above the grid.
 */
import { createStore } from '@flowact/data';
import type { Grid as GridEngine } from '@flowact/grid';
import { flushSync, mount, unmount } from 'svelte';
import App from './grid-svelte.svelte';
import { searchBox } from './grid-search-box.ts';
import { componentLog as log, gridEvents, makeItems, type Item, type WrapperGridDemo } from './grid-scenario.ts';

performance.mark('fs:render-start');
const params = new URLSearchParams(location.search);
const store = createStore<Item>({ getId: (r) => r.id, records: makeItems(Number(params.get('rows') ?? 10_000)) });
const app = mount(App, { target: document.getElementById('root') as HTMLElement, props: { store, selectAll: params.get('select') === 'all' } });
// Effects, the grid's attachment among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

/** Applies a change now, as the React page's flushSync does. */
const now = (change: () => void): void => {
  change();
  flushSync();
};
const demo: WrapperGridDemo = {
  columns: (n) => now(() => app.setCount(n)),
  rowClass: () => now(() => app.setRowClass()),
  rowHeights: (h) => now(() => app.setRowHeights(h)),
  filter: (t) => now(() => app.setText(t)),
  search: (t) => now(() => app.setSearch(t)),
  columnState: (s) => now(() => app.setColumnState(s)),
  selection: (s) => now(() => app.setSelection(s)),
  messages: (m) => now(() => app.setMessages(m)),
  unmount: () => void unmount(app),
};
const engine = (): GridEngine<Item> | null | undefined => app.engine();
Object.defineProperty(window, 'grid', { get: engine, configurable: true });
Object.assign(window, { store, log, demo, gridEvents });
searchBox(demo.search, engine);
