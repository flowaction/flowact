<script lang="ts">
  import { mountChevron, type MenuItemContent, type SplitButtonProps } from '@flowact/ui';
  import { mountSplit, SPLIT_BUTTON_MESSAGES, SPLIT_CLASS } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Button from './Button.svelte';
  import { given } from './given.ts';
  import Menu from './Menu.svelte';

  let {
    items,
    onSelect,
    menuDisabled,
    messages: said,
    side,
    align,
    sideOffset,
    open = $bindable(),
    defaultOpen,
    onOpenChange,
    item,
    children,
    class: extra,
    ...button
  }: SplitButtonProps & { onPress?: () => void; children: Snippet; item?: Snippet<[MenuItemContent]>; class?: string } & Omit<HTMLButtonAttributes, keyof SplitButtonProps | 'class' | 'children'> = $props();
  const messages = $derived.by(useMessages('splitButton', () => said));
  const look = $derived(given({ variant: button.variant, size: button.size, tone: button.tone }));
  const off = $derived(button.disabled === true || button.loading === true || menuDisabled === true);
</script>

<div role="group" class={[SPLIT_CLASS.group, extra]} {@attach mountSplit}>
  <Button {...button as object}>{@render children()}</Button>
  <Menu {items} {...given({ onSelect, side, align: align ?? 'end', sideOffset, defaultOpen, onOpenChange, item }) as object} bind:open={() => open as boolean, (next) => (open = next)}>
    {#snippet trigger(props)}
      <Button {...props} {...look} label={messages?.more ?? SPLIT_BUTTON_MESSAGES.more} class={SPLIT_CLASS.more} disabled={off}><span class="fs-icon fs-icon-slot" {@attach mountChevron}></span></Button>
    {/snippet}
  </Menu>
</div>
