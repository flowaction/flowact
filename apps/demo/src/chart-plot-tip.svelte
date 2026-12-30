<!-- A plot tooltip's content that reads the value set above the plot and counts its mounts in the page log. -->
<script lang="ts">
  import { getContext, onDestroy } from 'svelte';
  import { tipLog } from './chart-plot-setup.ts';

  const { label }: { label: string } = $props();
  const parent = getContext<string>('parent-value') ?? 'missing';
  tipLog.mounted++;
  onDestroy(() => void tipLog.unmounted++);
</script>

<span data-parent={parent}>{label}</span>
