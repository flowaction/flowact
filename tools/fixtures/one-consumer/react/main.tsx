// Consumer app for tools/check-one.mjs: everything from the one installed package, a Grid from a subpath and
// the basic UI from the framework barrel, with no @ui-sdk anywhere in the app's dependencies.
import { createStore, type Scalar } from 'flowact/data';
import { Grid, type GridColumn } from 'flowact/react/grid';
import { Button, Dialog, Select } from 'flowact/react';
import { createRoot } from 'react-dom/client';

interface Item { readonly id: number; readonly name: string; readonly team: string }

const store = createStore<Item>({
  getId: (r) => r.id,
  records: Array.from({ length: 1000 }, (_, id) => ({ id, name: `item ${id}`, team: `team ${id % 3}` })),
});
const columns: readonly GridColumn<Item>[] = [
  { id: 'name', header: 'Name', value: (r) => r.name, cell: (value: Scalar, record: Item) => <span data-index={record.id}>{String(value)}</span> },
  { id: 'team', header: 'Team', value: (r) => r.team },
];

const items = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];

const host = document.getElementById('root') as HTMLElement;
host.style.height = '600px';
createRoot(host).render(
  <>
    <Button variant="primary" onPress={() => { host.dataset['pressed'] = '1'; }}>Rename</Button>
    <Select items={items} value="a" aria={{ 'aria-label': 'Team' }} onChange={() => {}} />
    <Dialog open title="Edit" onOpenChange={() => {}}><span data-body>body</span></Dialog>
    <Grid source={store} columns={columns} label="Items" />
  </>,
);
