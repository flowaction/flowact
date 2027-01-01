<!-- One side of the page of two languages. -->
<script lang="ts">
  import { Gantt, Grid, Scheduler } from '@flowact/svelte';
  import { DatePicker, Dialog, Pagination, Select } from '@flowact/ui-svelte';
  import type { Side } from './languages-setup.ts';

  const { side }: { side: Side } = $props();
  const { words, items, grid, gantt, scheduler } = $derived(side);
</script>

<Select {items} aria={{ 'aria-label': words.status }} clearable />
<DatePicker value="2027-01-13" aria-label={words.due} />
<Dialog title={words.dialog}>
  {#snippet trigger(given)}<button type="button" class="demo-btn" {...given}>{words.show}</button>{/snippet}
  <Pagination total={90} pageSize={10} />
</Dialog>
<div style="height:260px;width:100%"><Grid {...grid} /></div>
<div style="height:260px;width:100%"><Gantt {...gantt} /></div>
<div style="height:420px;width:100%"><Scheduler {...scheduler} /></div>
