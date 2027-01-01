<script lang="ts">
  import type { MentionEvents, MentionProps } from '@flowact/ui';
  import { MENTION_CLASS, mountMention, type MentionHandle, type MentionState } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { onMount, untrack } from 'svelte';
  import Textarea from './Textarea.svelte';

  // The class goes to the box, every other native attribute to the textarea.
  let { items, trigger, loading, messages: said, onSearch, onMention, value = $bindable(), class: extra, ...rest }: MentionProps & MentionEvents & { class?: string } & Record<string, unknown> = $props();
  const messages = $derived.by(useMessages('mention', () => said));
  let root: HTMLDivElement;
  let handle: MentionHandle | undefined;
  const state = () => ({ items, trigger, loading, messages, onSearch, onMention }) as MentionState;
  onMount(() => {
    handle = mountMention(root, state());
    return () => {
      handle?.destroy();
      handle = undefined;
    };
  });
  $effect(() => {
    const next = state();
    untrack(() => handle?.update(next));
  });
</script>

<div class={[MENTION_CLASS, extra]} bind:this={root}><Textarea {...rest as object} bind:value={() => value as string, (next: string) => (value = next)} /></div>
