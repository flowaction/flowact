// Consumer app for tools/check-one.mjs: everything from the one installed package, a Grid from a subpath and
// the basic UI from the framework barrel, with no @ui-sdk anywhere in the app's dependencies.
import { createStore, type Scalar } from 'flowact/data';
import type { ColumnDef } from 'flowact/grid';
import { Grid } from 'flowact/vue/grid';
import { Button, Dialog, Select } from 'flowact/vue';
import { createApp, h } from 'vue';

interface Item { readonly id: number; readonly name: string; readonly team: string }

const store = createStore<Item>({
  getId: (r) => r.id,
  records: Array.from({ length: 1000 }, (_, id) => ({ id, name: `item ${id}`, team: `team ${id % 3}` })),
});
const columns: readonly ColumnDef<Item>[] = [
  { id: 'name', header: 'Name', value: (r) => r.name },
  { id: 'team', header: 'Team', value: (r) => r.team },
];
const items = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];
const cell = ({ value, record }: { value: Scalar; record: Item }) => h('span', { 'data-index': record.id }, String(value));

createApp({
  render: () => [
    h(Button, { variant: 'primary', onPress: () => { document.title = 'pressed'; } }, { default: () => 'Rename' }),
    h(Select, { items, modelValue: 'a', aria: { 'aria-label': 'Team' } }),
    h(Dialog, { open: true, title: 'Edit' }, { default: () => h('span', { 'data-body': '' }, 'body') }),
    h(Grid, { source: store, columns, label: 'Items' }, { 'cell-name': cell }),
  ],
}).mount(document.getElementById('root') as HTMLElement);
