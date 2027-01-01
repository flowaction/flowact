<!--
A few words about its trigger, on hover and on keyboard focus. Attributes go to the trigger, so a tooltip can stand in
the `trigger` snippet of another overlay: `{#snippet trigger(props)}<Tooltip {...props} text="Share">…`.
-->
<script lang="ts">
  import type { PlacementProps, TooltipProps } from '@flowact/ui';
  import { mountPopover, placement, POPOVER_CLASS as CLASS, tooltipType } from '@flowact/ui/internal';
  import { Tooltip, TooltipArrow, TooltipContent, TooltipShortcut, TooltipTrigger } from '@ui-sdk/svelte/tooltip';
  import type { Snippet } from 'svelte';

  let { trigger, text, purpose, side, align, sideOffset, delay, closeDelay, arrow, shortcut, open = $bindable(), defaultOpen, onOpenChange, ...rest }: TooltipProps & { trigger: Snippet<[Record<string, unknown>]> } = $props();
  const root = $derived({ defaultOpen, type: tooltipType(purpose), delay, closeDelay, shortcut } as object);
</script>

<Tooltip bind:open={() => open as boolean, () => {}} {...root} onOpenChange={(next: boolean) => {
    open = next;
    onOpenChange?.(next);
  }}>
  <TooltipTrigger {...rest}>
    {#snippet render({ props })}{@render trigger(props)}{/snippet}
  </TooltipTrigger>
  <TooltipContent {...placement({ side, align, sideOffset, arrow } as PlacementProps) as object} class={CLASS.tooltip}>
    {#if arrow}<TooltipArrow class={CLASS.arrow} />{/if}
    <span {@attach mountPopover}>{text}</span>
    {#if shortcut !== undefined}<TooltipShortcut class={CLASS.shortcut} />{/if}
  </TooltipContent>
</Tooltip>
