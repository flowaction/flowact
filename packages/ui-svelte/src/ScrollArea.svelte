<!-- A box that scrolls, with scrollbars of the theme. Give it a height, or a `max-height`. -->
<script lang="ts">
  import type { ScrollAreaProps } from '@flowact/ui';
  import { mountScrollArea, scrollAxes, scrollViewAttrs } from '@flowact/ui/internal';
  import { ScrollArea, ScrollAreaContent, ScrollAreaCorner, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport } from '@ui-sdk/svelte/scroll-area';
  import type { Snippet } from 'svelte';

  // The `currentTarget` of `onScroll` is the element that scrolls.
  const { axis, scrollbars, hideDelay, stickToEnd, fade, label, onScroll, class: extra, children, ...rest }: ScrollAreaProps & { /** `currentTarget` is the element that scrolls. */ onScroll?: (event: Event) => void; class?: string; children?: Snippet } = $props();
  const bars = $derived(scrollAxes({ axis, scrollbars } as ScrollAreaProps));
</script>

<ScrollArea {...rest} {...{ type: scrollbars === 'native' ? undefined : scrollbars, scrollHideDelay: hideDelay, stickToEnd } as object} data-fade={fade ? '' : undefined} class={['fs-scroll', extra]}>
  <ScrollAreaViewport class="fs-scroll-view" {...scrollViewAttrs({ label }) as object} onscroll={onScroll}>
    <ScrollAreaContent><div {@attach mountScrollArea}>{@render children?.()}</div></ScrollAreaContent>
  </ScrollAreaViewport>
  {#each bars as one (one)}
    <ScrollAreaScrollbar orientation={one} class="fs-scroll-bar"><ScrollAreaThumb class="fs-scroll-thumb" /></ScrollAreaScrollbar>
  {/each}
  {#if bars.length > 1}<ScrollAreaCorner />{/if}
</ScrollArea>
