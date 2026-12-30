<!-- The filter tree panel through the Svelte wrapper: the panel and the grid share one `where` state. -->
<script lang="ts">
  import type { FilterNode, Grid as GridEngine } from '@flowact/grid';
  import { FilterPanel, Grid, type GridExports } from '@flowact/svelte';
  import { options, whereState, type Item } from './grid-range-setup.ts';
  import { LOCALE } from './messages.ts';

  let where = $state.raw<FilterNode | undefined>(undefined);
  let grid: GridExports | undefined;

  export const current = (): FilterNode | undefined => where;
  export const set = (next: FilterNode | undefined): void => void (where = next);
  export const engine = (): GridEngine<Item> | null | undefined => grid?.engine();
</script>

<FilterPanel columns={options.columns} support={options.support} {where} onWhereChange={(next) => (where = next)} />
<Grid bind:this={grid} {...options} {...LOCALE} columnState={whereState(where)} />
