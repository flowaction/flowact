<!-- The fixture's Grid through the Svelte wrapper. `set` merges new props. -->
<script>
  import { Grid } from '@flowact/svelte';

  let { options, detail } = $props();
  let given = $state.raw(options);
  let grid;

  export const set = (next) => void (given = { ...given, ...next });
  export const engine = () => grid?.engine();
</script>

{#snippet rowDetail({ record })}
  <div class="detail">
    <h3>{record.name}</h3>
    <input aria-label="Note" />
    <div class="tall"><div></div></div>
  </div>
{/snippet}

<Grid bind:this={grid} {...given} rowDetail={detail ? rowDetail : undefined} />
