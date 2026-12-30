<!-- A graph node that reads the value set above the view and counts its mounts in the page log. -->
<script lang="ts">
  import { getContext, onDestroy } from 'svelte';
  import { log, nodeText, type Node } from './graph-setup.ts';

  const { node }: { node: Node } = $props();
  const parent = getContext<string>('parent-value') ?? 'missing';
  log.created++;
  onDestroy(() => void log.destroyed++);
</script>

<div data-parent={parent}>{nodeText(node)}</div>
