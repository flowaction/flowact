<!-- The fixture's Gantt through the Svelte wrapper. `swap` passes a new `resources` prop. -->
<script>
  import { Gantt } from '@flowact/svelte';

  let { options } = $props();
  let resources = $state.raw(options.resources);
  let gantt;

  export const swap = (next) => void (resources = next);
  export const engine = () => gantt?.engine();
</script>

<Gantt bind:this={gantt} {...options} {resources} />
