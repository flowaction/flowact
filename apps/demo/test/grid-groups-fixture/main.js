// Grids for grid-groups.test.mjs. `?server`: one million records that a server groups by region, then by team, and
// answers a branch at a time; `window.calls` lists the parent, start and count of each request. Otherwise six orders
// in the page, with columns that offer grouping, and `make(view)` to create the grid again from a saved view.
import { connect, createStore } from '@flowact/data';
import { createGrid, gridPivot, gridSheet, loadAllRows } from '@flowact/grid';

const root = document.getElementById('root');

const REGIONS = ['EU', 'JP', 'KR', 'US'];
// `?teams=` and `?rows=` make the server smaller, for a test that reads all of it.
const size = (name, all) => Number(new URLSearchParams(location.search).get(name) ?? all);
const TEAMS = size('teams', 250);
const PER_TEAM = size('rows', 1000);

function server() {
  const calls = [];
  const store = createStore({ getId: (r) => r.id });
  const connection = connect(
    store,
    {
      async loadRows({ parent, start, count }) {
        calls.push([parent, start, count]);
        const page = (n, make) => Array.from({ length: Math.max(0, Math.min(n, start + count) - start) }, (_, k) => make(start + k));
        if (parent.length === 0) return { records: [], end: true, totals: { cost: 5_000_000 }, groups: REGIONS.map((value) => ({ value, count: TEAMS * PER_TEAM, rows: TEAMS, aggregates: { cost: 1_250_000 } })) };
        // Not what the records add up to, so a total made in the page would show.
        if (parent.length === 1) return { records: [], end: start + count >= TEAMS, groups: page(TEAMS, (i) => ({ value: `Team ${i}`, count: PER_TEAM, aggregates: { cost: 5000 } })) };
        return { end: start + count >= PER_TEAM, records: page(PER_TEAM, (i) => ({ id: `${parent.join('/')}/${i}`, name: `Order ${i}`, region: parent[0], team: parent[1], cost: 1 })) };
      },
      save: async () => ({}),
    },
    { getId: (r) => r.id },
  );
  const columns = [
    { id: 'name', header: 'Name', value: (r) => r.name, width: 260 },
    { id: 'region', header: 'Region', value: (r) => r.region, width: 160, groupable: true },
    { id: 'team', header: 'Team', value: (r) => r.team, width: 160, groupable: true },
    { id: 'cost', header: 'Cost', value: (r) => r.cost, width: 160, type: 'number', aggregate: 'sum' },
  ];
  const support = { sort: [], maxSort: 0, filter: {}, group: { keys: { region: ['value'], team: ['value'] }, depth: 2 } };
  const grid = createGrid(root, { source: store, connection, support, columns, label: 'Orders', columnState: { columns: [], sort: [], filters: {}, group: [{ col: 'region' }] } });
  return { grid, store, calls, loadAllRows, gridSheet };
}

function local() {
  const store = createStore({
    getId: (r) => r.id,
    records: [
      { id: 1, name: 'A', region: 'EU', due: '2026-01-05', cost: 10 },
      { id: 2, name: 'B', region: 'EU', due: '2026-02-10', cost: 20 },
      { id: 3, name: 'C', region: 'US', due: '2026-01-20', cost: 30 },
      { id: 4, name: 'D', region: 'US', due: '2026-01-31', cost: 40 },
      { id: 5, name: 'E', region: 'KR', due: '', cost: 50 },
      { id: 6, name: 'F', region: 'US', due: '2026-03-01', cost: 60 },
    ],
  });
  const columns = [
    { id: 'name', header: 'Name', value: (r) => r.name, width: 200 },
    { id: 'region', header: 'Region', value: (r) => r.region, width: 160, groupable: true },
    { id: 'due', header: 'Due', value: (r) => r.due, width: 200, type: 'date', groupable: ['month', 'year'] },
    { id: 'cost', header: 'Cost', value: (r) => r.cost, width: 160, type: 'number', aggregate: 'sum' },
  ];
  const app = { store };
  app.make = (view) => {
    app.grid?.destroy();
    app.grid = createGrid(root, { source: store, columns, label: 'Orders', pivotEngine: gridPivot, ...(view && { view }) });
  };
  app.make();
  return app;
}

root.style.height = '100vh';
window.app = new URLSearchParams(location.search).has('server') ? server() : local();
