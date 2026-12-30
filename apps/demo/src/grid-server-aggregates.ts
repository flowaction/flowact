/**
 * A grid whose group and summary aggregates come from the server (fixtures/server-aggregates). The full load answers
 * the records with the server's aggregates; `?range` serves the same records through `loadRows` with the server's
 * totals. Saves wait until `window.server.answer()` resolves the oldest one with the fixture's `afterEdit` aggregates.
 */
import { connect, createStore, type DataProvider, type SaveResult, type ServerAggregates } from '@flowact/data';
import { createGrid, type ColumnDef } from '@flowact/grid';
import { isoDate, keyField } from '@flowact/time';
import raw from '../../../fixtures/server-aggregates/project.json?raw';

interface Item {
  readonly id: string;
  readonly name: string;
  readonly column: string;
  readonly kind: string;
  readonly duration: number;
  readonly start: string;
}

const fixture = JSON.parse(raw) as { readonly records: readonly Item[]; readonly aggregates: ServerAggregates; readonly afterEdit: ServerAggregates };
const range = new URLSearchParams(location.search).has('range');
const getId = (r: Item): string => r.id;

const pending: ((result: SaveResult<Item>) => void)[] = [];
const save = (): Promise<SaveResult<Item>> => new Promise((resolve) => pending.push(resolve));
const provider: DataProvider<Item> = range
  ? { save, loadRows: async ({ start, count }) => ({ records: fixture.records.slice(start, start + count), end: start + count >= fixture.records.length, ...(fixture.aggregates.totals && { totals: fixture.aggregates.totals }) }) }
  : { save, load: async () => ({ records: fixture.records, aggregates: fixture.aggregates }) };

const columns: readonly ColumnDef<Item>[] = [
  { id: 'name', header: 'Name', value: (r) => r.name, width: 160 },
  { id: 'column', header: 'Column', value: (r) => r.column, width: 100 },
  { id: 'kind', header: 'Kind', value: (r) => r.kind, width: 110 },
  { id: 'duration', header: 'Duration', type: 'number', value: (r) => r.duration, set: (r, v) => ({ ...r, duration: v as number }), aggregate: 'sum', width: 140 },
  { id: 'start', header: 'Start', time: keyField('start', isoDate), aggregate: 'min', width: 170 },
];
const query = range ? {} : { groupBy: [{ value: (r: Item) => r.column }, { value: (r: Item) => r.kind }] };

const store = createStore<Item>({ getId });
const connection = connect(store, provider, { getId });
await connection.ready;

performance.mark('fs:render-start');
const grid = createGrid(document.getElementById('root') as HTMLElement, { source: store, columns, query, connection, zone: 'UTC', label: 'Server aggregates' });
performance.mark('fs:first-render');

const server = {
  saves: () => pending.length,
  answer: () => pending.shift()?.({ aggregates: fixture.afterEdit }),
};
Object.assign(window, { grid, store, connection, server });
