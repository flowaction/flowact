// A Grid whose Labels column holds several values in one field, for grid-values.test.mjs, with a filter panel beside
// it. The record keeps label ids (`api`, `api2`, `ui`) and the column shows their names: `value` joins the whole
// field for the cell, copy and sorting, and `values` hands the filters and the search one id at a time. Alpha holds
// two labels, Bravo one, Charlie one whose name starts with Alpha's, and Delta none.
import { createStore } from '@flowact/data';
import { createFilterPanel, createGrid } from '@flowact/grid';

const NAMES = { api: 'API', api2: 'API v2', ui: 'UI' };
const name = (id) => NAMES[id] ?? String(id);
const store = createStore({
  getId: (r) => r.id,
  records: [
    { id: 'a', name: 'Alpha', labels: ['api', 'ui'] },
    { id: 'b', name: 'Bravo', labels: ['ui'] },
    { id: 'c', name: 'Charlie', labels: ['api2'] },
    { id: 'd', name: 'Delta', labels: [] },
  ],
});
const columns = [
  { id: 'name', header: 'Name', value: (r) => r.name, width: 140 },
  {
    id: 'labels',
    header: 'Labels',
    type: 'set',
    width: 220,
    value: (r) => r.labels.join(' '),
    values: (r) => r.labels,
    options: ['api', 'api2', 'ui'],
    // One id or the whole field: the filter lists and the editor pass one, the cell the joined value.
    format: (v) => String(v).split(' ').filter((s) => s !== '').map(name).join(', '),
  },
];
const grid = createGrid(document.getElementById('root'), { source: store, columns, label: 'Items', headerFilters: true, locale: 'en-US' });
const panel = createFilterPanel(document.getElementById('panel'), {
  columns,
  onWhereChange(where) {
    const { where: _, ...rest } = grid.getColumnState();
    grid.setColumnState(where ? { ...rest, where } : rest);
  },
});
/** The names of the rows the grid shows, in display order. */
const rows = () => grid.getRows().rows.flatMap((r) => (r.kind === 'record' ? [store.get(r.id).name] : []));
Object.assign(window, { grid, store, panel, rows, NAMES });
