<!-- A Region cell that reads the value set above the grid and counts its mounts in the page log. -->
<script lang="ts">
  import type { Scalar } from '@flowact/data';
  import { getContext, onDestroy } from 'svelte';
  import { componentLog as log } from './grid-scenario.ts';

  const { value }: { value: Scalar } = $props();
  const parent = getContext<string>('parent-value') ?? 'missing';
  log.mounted++;
  onDestroy(() => void log.unmounted++);
</script>

<span data-parent={parent}>{value}</span>
