<!-- The `?editor=custom` event editor: one textarea of the title that reads the value set above the scheduler. -->
<script lang="ts">
  import { getContext, onDestroy } from 'svelte';
  import { editorLog, options, type Row } from './scheduler-setup.ts';

  const { record, onchange }: { record: Row; onchange: (draft: Partial<Row>) => void } = $props();
  const parent = getContext<string>('app-value') ?? 'missing';
  onDestroy(() => void editorLog.destroyed++);
</script>

<textarea name="title" aria-label="Title" data-editor="svelte" data-parent={parent} value={options.title(record)} oninput={(e) => onchange({ title: e.currentTarget.value })}></textarea>
