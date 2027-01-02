<!-- The column panel through the Svelte wrapper: the panel and the grid share one `columnState`. -->
<script lang="ts">
  import type { ColumnState, Grid as GridEngine } from '@flowact/grid';
  import { ColumnPanel, Grid, type GridExports } from '@flowact/svelte';
  import { options, panelOptions, saved, type Order } from './grid-column-panel-setup.ts';

  let columnState = $state.raw<ColumnState | undefined>(saved);
  let grid: GridExports | undefined;
  const onColumnStateChange = (next: ColumnState): void => void (columnState = next);

  export const current = (): ColumnState | undefined => columnState;
  export const set = onColumnStateChange;
  export const engine = (): GridEngine<Order> | null | undefined => grid?.engine();
</script>

<ColumnPanel {...panelOptions} {columnState} {onColumnStateChange} />
<Grid bind:this={grid} {...options} {columnState} {onColumnStateChange} />
