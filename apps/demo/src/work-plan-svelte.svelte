<script lang="ts">
  import { Gantt, Grid, Scheduler } from '@flowact/svelte';
  import { gantt, hours, team } from './work-plan-setup.ts';

  let g = $state<ReturnType<typeof Gantt>>();
  let t = $state<ReturnType<typeof Grid>>();
  let s = $state<ReturnType<typeof Scheduler>>();
  export const engines = { gantt: () => g?.engine(), grid: () => t?.engine(), scheduler: () => s?.engine() };
</script>

<div><Gantt {...gantt} bind:this={g} /></div>
<div><Grid {...hours} bind:this={t} /></div>
<div><Scheduler {...team} bind:this={s} /></div>
