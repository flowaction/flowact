<!-- A Days cell of the Gantt's task grid that reads the value set above the Gantt and counts its mounts in the page log. -->
<script lang="ts">
  import type { Scalar } from '@flowact/data';
  import { getContext, onDestroy } from 'svelte';
  import { daysText, log } from './gantt-setup.ts';

  const { value }: { value: Scalar } = $props();
  const parent = getContext<string>('parent-value') ?? 'missing';
  log.mounted++;
  onDestroy(() => void log.unmounted++);
</script>

<span data-parent={parent}>{daysText(value)}</span>
