<script lang="ts">
  import type { MessageScrollerProps } from '@flowact/ui';
  import { CHAT_CLASS, MESSAGE_SCROLLER_MESSAGES, mountMessageScroller, type Mounted } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { announce } from '@ui-sdk/core';
  import { createScrollAreaController, ScrollArea, ScrollAreaScrollToEnd, ScrollAreaViewport } from '@ui-sdk/svelte/scroll-area';
  import { onMount, type Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { given } from './given.ts';

  // Fills its parent, so give that one a height.
  const { follow, onReachStart, messages: said, class: extra, children, ...rest }: MessageScrollerProps & { children?: Snippet; class?: string } & Omit<HTMLAttributes<HTMLDivElement>, 'class' | 'children'> = $props();
  const messages = $derived.by(useMessages('messageScroller', () => said));
  const controller = createScrollAreaController();
  let rows: HTMLElement;
  let mounted: Mounted | undefined;
  onMount(() => {
    mounted = mountMessageScroller(rows.closest(`.${CHAT_CLASS.root}`) as HTMLElement, controller, announce, () => given({ follow, onReachStart, messages }));
    return () => mounted?.stop();
  });
  $effect(() => {
    void messages;
    mounted?.update();
  });
</script>

<ScrollArea {...rest as object} stickToEnd={follow !== false} {controller} class={[CHAT_CLASS.root, extra].filter(Boolean).join(' ')}>
  <ScrollAreaViewport class={CHAT_CLASS.view} role="region" aria-label={messages?.label ?? MESSAGE_SCROLLER_MESSAGES.label}>
    <div class={CHAT_CLASS.rows} role="log" aria-live="off" bind:this={rows}>{@render children?.()}</div>
  </ScrollAreaViewport>
  <ScrollAreaScrollToEnd class={CHAT_CLASS.end} data-variant="outline" data-size="sm" />
</ScrollArea>
