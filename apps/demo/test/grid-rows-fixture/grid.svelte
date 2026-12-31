<!-- The fixture's Grid through the Svelte wrapper. `set` merges new props. -->
<script>
  import { Grid } from '@flowact/svelte';

  let { options } = $props();
  let given = $state.raw(options);
  let grid;

  export const set = (next) => void (given = { ...given, ...next });
  export const engine = () => grid?.engine();
</script>

<Grid bind:this={grid} {...given} />
