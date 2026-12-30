<!-- The `?content=app` event content: the title in a span that reads the value set above the scheduler, counted in the page log. -->
<script lang="ts">
  import { getContext, onDestroy } from 'svelte';
  import { contentLog, options, type Row } from './scheduler-setup.ts';

  const { record }: { record: Row } = $props();
  const parent = getContext<string>('app-value') ?? 'missing';
  contentLog.mounted++;
  onDestroy(() => void contentLog.unmounted++);
</script>

<span data-parent={parent}>{options.title(record)}</span>
