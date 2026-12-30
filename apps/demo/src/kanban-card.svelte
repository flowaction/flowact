<!-- A Kanban card that reads the value set above the board and counts its mounts in the page log. -->
<script lang="ts">
  import { getContext, onDestroy } from 'svelte';
  import { log, meta, type Task } from './kanban-scenario.ts';

  const { task }: { task: Task } = $props();
  const parent = getContext<string>('parent-value') ?? 'missing';
  log.created++;
  onDestroy(() => void log.destroyed++);
</script>

<div data-parent={parent}>{task.title}</div><div class="meta" dir="auto">{meta(task)}</div>
