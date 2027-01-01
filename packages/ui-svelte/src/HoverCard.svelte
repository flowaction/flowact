<!-- A preview of what a link points to. The `trigger` snippet draws that link. -->
<script lang="ts">
  import type { HoverCardProps, PlacementProps } from '@flowact/ui';
  import { mountPopover, placement, POPOVER_CLASS as CLASS } from '@flowact/ui/internal';
  import { HoverCard, HoverCardArrow, HoverCardContent, HoverCardTrigger } from '@ui-sdk/svelte/hover-card';
  import type { Snippet } from 'svelte';

  let { trigger, children, side, align, sideOffset, delay, closeDelay, arrow, disabled, open = $bindable(), defaultOpen, onOpenChange, class: extra, ...rest }: HoverCardProps & { class?: string; trigger: Snippet<[Record<string, unknown>]>; children?: Snippet } = $props();
</script>

<HoverCard bind:open={() => open as boolean, () => {}} {...{ defaultOpen, delay, closeDelay, disabled } as object} onOpenChange={(next: boolean) => {
    open = next;
    onOpenChange?.(next);
  }}>
  <HoverCardTrigger>
    {#snippet render({ props })}{@render trigger(props)}{/snippet}
  </HoverCardTrigger>
  <HoverCardContent {...rest} {...placement({ side, align, sideOffset, arrow } as PlacementProps) as object} class={[CLASS.popover, extra]}>
    {#if arrow}<HoverCardArrow class={CLASS.arrow} />{/if}
    <div class={CLASS.body} {@attach mountPopover}>{@render children?.()}</div>
  </HoverCardContent>
</HoverCard>
