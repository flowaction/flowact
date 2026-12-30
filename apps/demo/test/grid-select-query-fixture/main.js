// grid-range.html's server (100,000 rows, 50 a page) with a checkbox column and `selectAll: 'query'`, for
// grid-select-query.test.mjs. `window.events` holds every onSelectionChange value as plain data: a query selection as
// its exceptions and query, an id list as its rows. `window.shape` is the value the grid holds now, read the same way.
// `?mode=received` leaves the option off, `?initial=query` makes the grid with a query selection (so, controlled),
// and `?selectable=skip` keeps every tenth record out of row selection.
import { createGrid } from '@flowact/grid';
import { connection, options, server, store } from '../../src/grid-range-setup.ts';

const params = new URLSearchParams(location.search);
const plain = (s) => (s.all ? { except: [...s.all.except], query: s.all.query, rowsKey: Object.hasOwn(s, 'rows') } : { rows: [...s.rows] });
const events = [];
const query = { sort: [], filters: {}, zone: 'Asia/Seoul' };
// A record the source keeps out of row selection: the query still names it, so the grid draws and counts it out.
const skipped = (id) => Number(id) % 10 === 3;
const source = params.get('selectable') === 'skip' ? Object.assign(Object.create(store), { selectable: (id) => !skipped(id) }) : store;
const grid = createGrid(document.getElementById('root'), {
  ...options,
  source,
  checkboxSelection: true,
  ...(params.get('mode') !== 'received' && { selectAll: 'query' }),
  ...(params.get('initial') === 'query' && { selection: { all: { query, except: [] }, anchor: null, ranges: [] } }),
  onSelectionChange: (s) => events.push(plain(s)),
});
const shape = () => plain(grid.getSelection());
/** How many records in the store the source keeps out of row selection: in range mode, earlier queries' too. */
const skippedRows = () => [...store.ids()].filter(skipped).length;
/** How many of them the current query answers with, as far as the grid has received them. */
const windowSkipped = () => grid.getRows().rows.filter((r) => r?.kind === 'record' && skipped(r.id)).length;
Object.assign(window, { grid, store, connection, server, events, shape, query, skippedRows, windowSkipped });
