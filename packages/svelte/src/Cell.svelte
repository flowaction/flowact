<!-- One snippet or component mounted into an engine element: a grid cell, a Kanban card, event content, or an editor. `set` gives a snippet the next arguments; the snippet updates in Svelte's next flush. -->
<script lang="ts" generics="T extends object">
  import type { Component, Snippet } from 'svelte';

  const { snippet, component: Mounted, args: initial }: { snippet?: Snippet<[T]>; component?: Component<T>; args: T } = $props();
  // svelte-ignore state_referenced_locally
  let args = $state.raw(initial);

  export function set(next: T): void {
    args = next;
  }

  let flushed = false;
  $effect(() => void (flushed = true));

  /** Whether Svelte has run the effects of this cell, so that unmounting it also runs their teardowns, `onDestroy` among them. */
  export function settled(): boolean {
    return flushed;
  }
</script>

{#if snippet}
  {@render snippet(args)}
{:else if Mounted}
  <Mounted {...args} />
{/if}
