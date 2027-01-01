// A Grid over a text, a set, a number and a date column, for grid-filters.test.mjs, with a filter panel whose Apply
// button holds its changes. `?values=N` gives the City column N different values, `?rtl` turns the page right to left,
// `?state=` restores a saved column state, and `?zone=` sets the grid's zone.
import { createStore } from '@flowact/data';
import { createFilterPanel, createGrid } from '@flowact/grid';

const q = new URLSearchParams(location.search);
if (q.has('rtl')) document.documentElement.dir = 'rtl';
const many = Number(q.get('values') ?? 0);
const DUE = ['2026-06-30', '2026-07-01', '2026-07-05', '2026-07-06', '2026-07-12', '2026-07-13', '2026-07-31', null];
const CITY = ['Oslo', 'Lima', 'Osaka', 'Paris', 'Quito', 'Porto', 'Turin', null];
const NAME = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Alphabet', 'Foxtrot', ''];
const COST = [100, 50, 200, 100, 0, -5, 300, null];
const records = many
  ? Array.from({ length: many }, (_, i) => ({ id: i, name: `Item ${i}`, city: `City ${String((i * 7919) % many).padStart(6, '0')}`, cost: i, due: '2026-07-01' }))
  : NAME.map((name, id) => ({ id, name, city: CITY[id], cost: COST[id], due: DUE[id] }));
const store = createStore({ getId: (r) => r.id, records });
const columns = [
  { id: 'name', header: 'Name', value: (r) => r.name, width: 260 },
  { id: 'city', header: 'City', type: 'set', value: (r) => r.city, width: 200, options: CITY.filter(Boolean) },
  { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost, width: 260 },
  { id: 'due', header: 'Due', type: 'date', value: (r) => r.due, width: 320 },
];
const states = [];
const grid = createGrid(document.getElementById('root'), {
  source: store,
  columns,
  label: 'Items',
  headerFilters: true,
  locale: 'en-US',
  zone: q.get('zone') ?? 'UTC',
  ...(q.has('weekStart') && { weekStart: Number(q.get('weekStart')) }),
  ...(q.has('state') && { columnState: JSON.parse(q.get('state')) }),
  onColumnStateChange: (s) => states.push(s),
});
const sent = [];
const panel = createFilterPanel(document.getElementById('panel'), {
  columns,
  apply: true,
  onWhereChange(where) {
    sent.push(where);
    const { where: _, ...rest } = grid.getColumnState();
    grid.setColumnState(where ? { ...rest, where } : rest);
  },
});
/** The names of the rows the grid shows, in display order. */
const rows = () => grid.getRows().rows.flatMap((r) => (r.kind === 'record' ? [store.get(r.id).name] : []));
Object.assign(window, { grid, store, panel, rows, states, sent });
