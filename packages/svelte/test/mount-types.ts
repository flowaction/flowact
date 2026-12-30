/** Type test, read by `tsc` only: the record type of a view made with Svelte's `mount`. */
import type { Store } from '@flowact/data';
import type { ColumnDef, Grid as GridEngine } from '@flowact/grid';
import { mount, type Snippet } from 'svelte';
import { Grid, type GridCellArgs } from '../src/index.ts';

interface Task {
  readonly id: string;
  readonly name: string;
}
declare const store: Store<Task>;
declare const columns: readonly ColumnDef<Task>[];
declare const cell: Snippet<[GridCellArgs<Task>]>;
declare const target: HTMLElement;

// Without the type parameter: any record, as an app written before it has.
mount(Grid, { target, props: { source: store, columns, label: 'Tasks', cells: { name: cell } } });
const typed = mount(Grid<Task>, { target, props: { source: store, columns, label: 'Tasks', cells: { name: cell } } });
export const engine: GridEngine<Task> | null = typed.engine();
mount(Grid<Task>, {
  target,
  props: {
    source: store,
    label: 'Tasks',
    // @ts-expect-error Task has no `nam`
    columns: [{ id: 'name', header: 'Name', value: (r) => r.nam }],
  },
});
