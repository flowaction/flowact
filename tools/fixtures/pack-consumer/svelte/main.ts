// Svelte consumer for tools/check-pack.mjs: a Grid and a Kanban board. The package ships .svelte source, so
// vite-plugin-svelte compiles it.
import { createStore } from '@flowact/data';
import type { ColumnDef } from '@flowact/grid';
import { evenKeys, type ColumnDef as BoardColumnDef } from '@flowact/kanban';
import { Grid, Kanban, type GridCellArgs, type KanbanCardArgs } from '@flowact/svelte';
import { createRawSnippet, mount } from 'svelte';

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
const name = createRawSnippet<[GridCellArgs]>((args) => ({ render: () => `<span data-index="${args().record.id}">${String(args().value)}</span>` }));

mount(Grid, { target: document.getElementById('root') as HTMLElement, props: { source: store, columns, label: 'Items', cells: { name } } });

interface Task {
  readonly id: number;
  readonly title: string;
  readonly status: string;
  readonly order: string;
}

const tasks = createStore<Task>({
  getId: (r) => r.id,
  records: evenKeys(20).map((order, id) => ({ id, title: `task ${id}`, status: id % 2 ? 'done' : 'todo', order })),
});
const board: readonly BoardColumnDef[] = [
  { id: 'todo', label: 'To do' },
  { id: 'done', label: 'Done' },
];
const card = createRawSnippet<[KanbanCardArgs]>((args) => ({ render: () => `<span data-card="${args().record.id}">${args().record.title}</span>` }));

mount(Kanban, { target: document.getElementById('board') as HTMLElement, props: { store: tasks, column: 'status', columns: board, rank: 'order', cardHeight: 40, label: 'Tasks', card } });
