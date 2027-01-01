<script lang="ts">
  import type { PlacementProps, PopoverProps } from '@flowact/ui';
  import { closeAttrs, mountClose, mountPopover, openDetails, placement, POPOVER_CLASS as CLASS } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { createPopoverController, Popover, PopoverArrow, PopoverClose, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from '@ui-sdk/svelte/popover';
  import type { Snippet } from 'svelte';

  let {
    trigger,
    children,
    title,
    description,
    side,
    align,
    sideOffset,
    arrow,
    anchor,
    width,
    modal,
    closeButton,
    initialFocus,
    finalFocus,
    messages: said,
    open = $bindable(),
    defaultOpen,
    onOpenChange,
    class: extra,
    ...rest
  }: PopoverProps & { class?: string; trigger?: Snippet<[Record<string, unknown>]>; children?: Snippet<[() => void]> } = $props();
  const messages = $derived.by(useMessages('close', () => said));

  const controller = createPopoverController();
  const close = () => void controller.close();
  const place = $derived({ ...placement({ side, align, sideOffset, arrow } as PlacementProps), anchor, initialFocus, finalFocus } as object);
</script>

<Popover bind:open={() => open as boolean, () => {}} {...{ defaultOpen, modal } as object} {controller} onOpenChange={(next: boolean, details: { reason: string }) => {
    open = next;
    onOpenChange?.(next, openDetails(details));
  }}>
  {#if trigger}
    <PopoverTrigger>
      {#snippet render({ props })}{@render trigger(props)}{/snippet}
    </PopoverTrigger>
  {/if}
  <PopoverContent {...rest} {...place} data-width={width} class={[CLASS.popover, extra]}>
    {#if arrow}<PopoverArrow class={CLASS.arrow} />{/if}
    <div class={CLASS.body} {@attach mountPopover}>
      {#if title !== undefined}<PopoverTitle class={CLASS.title}>{title}</PopoverTitle>{/if}
      {#if description !== undefined}<PopoverDescription class={CLASS.description}>{description}</PopoverDescription>{/if}
      {@render children?.(close)}
    </div>
    {#if closeButton}
      <PopoverClose {...closeAttrs(messages) as object} data-size="xs" type="button" class={CLASS.close}><span class="fs-icon-slot" {@attach mountClose}></span></PopoverClose>
    {/if}
  </PopoverContent>
</Popover>
