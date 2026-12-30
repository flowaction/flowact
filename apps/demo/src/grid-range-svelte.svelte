<!-- The vanilla range page's server and options through the Svelte wrapper, with `support` as a prop. -->
<script lang="ts">
  import type { QuerySupport } from '@flowact/data';
  import type { Grid as GridEngine } from '@flowact/grid';
  import { Grid, type GridExports } from '@flowact/svelte';
  import { options, support as initial, type Item } from './grid-range-setup.ts';

  let support = $state.raw<QuerySupport>(initial);
  let grid: GridExports | undefined;

  export const setSupport = (next: QuerySupport): void => void (support = next);
  export const engine = (): GridEngine<Item> | null | undefined => grid?.engine();
</script>

<Grid bind:this={grid} {...options} {support} />
