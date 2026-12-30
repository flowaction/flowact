<!-- The pivot pages' options through the Svelte wrapper, with `pivot` as a prop. -->
<script lang="ts">
  import type { Grid as GridEngine, GridPivot } from '@flowact/grid';
  import { Grid, type GridExports } from '@flowact/svelte';
  import { options, type Task } from './grid-pivot-setup.ts';

  let pivot = $state.raw<GridPivot>(options.pivot);
  let grid: GridExports | undefined;

  export const setPivot = (next: GridPivot): void => void (pivot = next);
  export const engine = (): GridEngine<Task> | null | undefined => grid?.engine();
</script>

<Grid bind:this={grid} {...options} {pivot} />
