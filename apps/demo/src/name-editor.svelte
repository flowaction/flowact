<!--
  A multiline editor: Shift+Enter is a newline, Enter commits. `?editor=late` draws it a microtask after the grid opens it,
  and `?editor=prepend` draws a button in front of it then.
-->
<script lang="ts">
  import type { Scalar } from '@flowact/data';
  import { getContext, onDestroy } from 'svelte';
  import { componentLog as log } from './grid-scenario.ts';

  const { value, onchange }: { value: Scalar; onchange: (draft: Scalar) => void } = $props();
  const parent = getContext<string>('parent-value') ?? 'missing';
  const mode = new URLSearchParams(location.search).get('editor');
  let shown = $state(mode !== 'late');
  let front = $state(false);
  if (mode === 'late') queueMicrotask(() => (shown = true));
  if (mode === 'prepend') queueMicrotask(() => (front = true));
  log.editors++;
  onDestroy(() => void log.editors--);
</script>

{#if front}
  <button type="button">Clear</button>
{/if}
{#if shown}
  <textarea
    rows="1"
    data-editor="svelte"
    data-parent={parent}
    value={value === null ? '' : String(value)}
    oninput={(e) => onchange(e.currentTarget.value)}
    onfocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
  ></textarea>
{/if}
