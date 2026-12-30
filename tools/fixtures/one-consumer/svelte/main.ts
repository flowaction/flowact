// Consumer app for tools/check-one.mjs: everything from the one installed package, a Grid from a subpath and
// the basic UI from the framework barrel, with no @ui-sdk anywhere in the app's dependencies.
import { createStore } from 'flowact/data';
import type { ColumnDef } from 'flowact/grid';
import { Grid, Button, Dialog, Select, type GridCellArgs } from 'flowact/svelte';
import { createRawSnippet, mount } from 'svelte';

interface Item { readonly id: number; readonly name: string; readonly team: string }

const store = createStore<Item>({
  getId: (r) => r.id,
  records: Array.from({ length: 1000 }, (_, id) => ({ id, name: `item ${id}`, team: `team ${id % 3}` })),
});
const columns: readonly ColumnDef<Item>[] = [
  { id: 'name', header: 'Name', value: (r) => r.name },
  { id: 'team', header: 'Team', value: (r) => r.team },
];
const cell = createRawSnippet<[GridCellArgs]>((args) => ({ render: () => `<span data-index="${args().record.id}">${String(args().value)}</span>` }));
const label = createRawSnippet(() => ({ render: () => '<span>Rename</span>' }));

const host = document.getElementById('root') as HTMLElement;
mount(Button, { target: host, props: { variant: 'primary', children: label, onPress: () => { document.title = 'pressed'; } } });
mount(Select, { target: host, props: { items: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], value: 'a', aria: { 'aria-label': 'Team' }, onChange: () => {} } });
mount(Dialog, { target: host, props: { open: true, title: 'Edit', onOpenChange: () => {}, children: createRawSnippet(() => ({ render: () => '<span data-body>body</span>' })) } });
mount(Grid, { target: host, props: { source: store, columns, label: 'Items', cells: { name: cell } } });
