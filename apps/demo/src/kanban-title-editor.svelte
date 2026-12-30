<!-- The `?editor=custom` card editor: one textarea of the title that reads the value set above the board. `?editor=late` draws it a microtask after the dialog opens. -->
<script lang="ts">
  import { getContext, onDestroy } from 'svelte';
  import { editorLog, type Task } from './kanban-scenario.ts';

  const { record, onchange }: { record: Task; onchange: (draft: Partial<Task>) => void } = $props();
  const parent = getContext<string>('parent-value') ?? 'missing';
  const late = new URLSearchParams(location.search).get('editor') === 'late';
  let shown = $state(!late);
  if (late) queueMicrotask(() => (shown = true));
  onDestroy(() => void editorLog.destroyed++);
</script>

{#if shown}
  <textarea name="title" aria-label="Title" data-editor="svelte" data-parent={parent} value={record.title} oninput={(e) => onchange({ title: e.currentTarget.value.trim() })}></textarea>
{/if}
