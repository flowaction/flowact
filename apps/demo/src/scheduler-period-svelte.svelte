<!-- The vanilla period page's server and options through the Svelte wrapper, with `connection` as a prop. -->
<script lang="ts">
  import type { Scheduler as SchedulerEngine } from '@flowact/scheduler';
  import { Scheduler, type SchedulerExports } from '@flowact/svelte';
  import { options, reconnect } from './scheduler-period-setup.ts';

  let connection = $state.raw(options.connection);
  let scheduler: SchedulerExports | undefined;

  export const swap = (): void => void (connection = reconnect());
  export const engine = (): SchedulerEngine | null | undefined => scheduler?.engine();
</script>

<Scheduler bind:this={scheduler} {...options} {connection} />
