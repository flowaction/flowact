// Vue consumer for tools/check-pack.mjs. The package ships plain components, so no Vue build plugin is needed.
import { createStore, type Scalar } from '@flowact/data';
import type { ColumnDef } from '@flowact/grid';
import { Grid } from '@flowact/vue';
import { createApp, h } from 'vue';

interface Item {
  readonly id: number;
  readonly name: string;
  readonly team: string;
}

const store = createStore<Item>({
  getId: (r) => r.id,
  records: Array.from({ length: 1000 }, (_, id) => ({ id, name: `item ${id}`, team: `team ${id % 3}` })),
});
const columns: readonly ColumnDef<Item>[] = [
  { id: 'name', header: 'Name', value: (r) => r.name },
  { id: 'team', header: 'Team', value: (r) => r.team },
];
const name = ({ value, record }: { value: Scalar; record: Item }) => h('span', { 'data-index': record.id }, String(value));

createApp({ render: () => h(Grid, { source: store, columns, label: 'Items' }, { 'cell-name': name }) }).mount(document.getElementById('root') as HTMLElement);
