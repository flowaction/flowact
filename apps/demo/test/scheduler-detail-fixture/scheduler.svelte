<!-- The fixture's scheduler through the Svelte wrapper. `setZone` passes a new `zone` prop. -->
<script>
  import { Scheduler } from '@flowact/svelte';

  let { options } = $props();
  let zone = $state(options.zone);

  export const setZone = (next) => void (zone = next);
</script>

<Scheduler {...options} {zone} />
