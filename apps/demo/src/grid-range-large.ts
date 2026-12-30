/**
 * Grid range mode over a server of N rows (`?rows=`, default 1,000,000) that makes each answered row from its index, so
 * the page heap holds only what the grid loaded. The server answers at once, in the order of the index, and sorts and
 * filters nothing. `fs:first-page` marks the first frame that shows row 0. The scale test reads it.
 */
import { connect, createStore, type RangeProvider } from '@flowact/data';
import { createGrid } from '@flowact/grid';
import { columns, makeItem, query, type Item } from './grid-scenario.ts';

const rows = Number(new URLSearchParams(location.search).get('rows') ?? 1_000_000);
const server = { calls: 0, rows: 0 };
const provider: RangeProvider<Item> = {
  async loadRows({ start, count }) {
    const end = Math.min(rows, start + count);
    server.calls++;
    server.rows += end - start;
    return { records: Array.from({ length: end - start }, (_, k) => makeItem(start + k)), end: end === rows, total: rows };
  },
  save: async (changes) => ({ records: changes.flatMap((c) => (c.after ? [c.after] : [])) }),
};
const store = createStore<Item>({ getId: (r) => r.id });
const connection = connect(store, provider, { getId: (r) => r.id });
const drawn = (): boolean => [...document.querySelectorAll('[role=gridcell]')].some((c) => c.textContent === makeItem(0).name);
const watch = (): void => void (drawn() ? performance.mark('fs:first-page') : requestAnimationFrame(watch));
requestAnimationFrame(watch);

performance.mark('fs:render-start');
const grid = createGrid(document.getElementById('root') as HTMLElement, { source: store, columns, query, connection, label: 'Items' });
performance.mark('fs:first-render');

Object.assign(window, { grid, store, connection, server });
