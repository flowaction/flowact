<!-- Pivot with its settings panel through the Svelte wrapper: the panel and the grid share `pivot` and `columnState` state. -->
<script lang="ts">
  import type { ColumnState, Grid as GridEngine, GridPivot } from '@flowact/grid';
  import { Grid, PivotPanel, type GridExports } from '@flowact/svelte';
  import { LOCALE } from './messages.ts';
  import { moreValues, options, type Task } from './grid-pivot-setup.ts';

  let pivot = $state.raw<GridPivot>(options.pivot);
  let columnState = $state.raw<ColumnState | undefined>(undefined);
  let grid: GridExports | undefined;

  export const current = (): GridPivot => pivot;
  export const engine = (): GridEngine<Task> | null | undefined => grid?.engine();
</script>

<PivotPanel columns={options.columns} {moreValues} {pivot} {columnState} {...LOCALE} onPivotChange={(next) => (pivot = next)} onColumnStateChange={(s) => (columnState = s)} />
<Grid bind:this={grid} {...options} {pivot} {columnState} onColumnStateChange={(s) => (columnState = s)} />
