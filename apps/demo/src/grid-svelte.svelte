<!-- The grid page's scenario through the Svelte wrapper, with a value set in context above the grid. -->
<script lang="ts">
  import type { Scalar, Store } from '@flowact/data';
  import type { ColumnDef, ColumnState, Grid as GridEngine, GridMessages, GridOptions, GridSelection } from '@flowact/grid';
  import { Grid, type GridExports } from '@flowact/svelte';
  import { setContext } from 'svelte';
  import { bandLevels, columns, highRowClass, logEvent, logMenu, logOpen, nameQuery, ownsNewline, requireName, searchOf, withBands, type Item } from './grid-scenario.ts';
  import { customMessages, GRID } from './messages.ts';
  import NameEditor from './name-editor.svelte';
  import RegionCell from './region-cell.svelte';

  const { store, selectAll }: { store: Store<Item>; selectAll: boolean } = $props();
  setContext('parent-value', 'parent');

  const wrapperColumns: readonly ColumnDef<Item>[] = withBands(columns, bandLevels(new URLSearchParams(location.search))).map((c) => (c.id === 'name' ? { ...c, editor: 'name', validate: requireName } : c));
  const editors = { name: { component: NameEditor, ownsKey: ownsNewline } };
  let count = $state(wrapperColumns.length);
  let text = $state<string | null>(null);
  let found = $state<string | null>(null);
  let columnState = $state.raw<ColumnState>();
  let selection = $state.raw<GridSelection>();
  let messages = $state.raw<Partial<GridMessages> | undefined>(customMessages ? GRID : undefined);
  let rowClass = $state.raw<GridOptions<Item>['rowClass']>(undefined);
  let rowHeights = $state.raw<GridOptions<Item>['rowHeights']>(undefined);
  let grid: GridExports | undefined;

  export const setCount = (n: number): void => void (count = n);
  export const setText = (t: string | null): void => void (text = t);
  export const setSearch = (t: string | null): void => void (found = t);
  export const setColumnState = (s: ColumnState): void => void (columnState = s);
  export const setSelection = (s: GridSelection): void => void (selection = s);
  export const setMessages = (m: Partial<GridMessages>): void => void (messages = m);
  export const setRowClass = (): void => void (rowClass = highRowClass);
  export const setRowHeights = (h: GridOptions<Item>['rowHeights']): void => void (rowHeights = h);
  export const engine = (): GridEngine<Item> | null | undefined => grid?.engine();
</script>

{#snippet region({ value }: { value: Scalar })}
  <RegionCell {value} />
{/snippet}

<Grid
  bind:this={grid}
  source={store}
  columns={wrapperColumns.slice(0, count)}
  query={nameQuery(text)}
  label="Items"
  treeColumn="name"
  headerFilters
  {editors}
  {messages}
  search={searchOf(found) ?? undefined}
  {rowClass}
  {rowHeights}
  {columnState}
  {selection}
  rowSelection={selectAll}
  checkboxSelection={selectAll || undefined}
  cellSelection={selectAll || undefined}
  onFocusChange={logEvent('focus')}
  onColumnStateChange={logEvent('columnState')}
  onSelectionChange={logEvent('selection')}
  onOpen={logOpen}
  onMenu={logMenu}
  onPaste={logEvent('paste')}
  onRowsChange={logEvent('rows')}
  onQueryChange={logEvent('query')}
  cells={{ region }}
/>
