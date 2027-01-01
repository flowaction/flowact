<!-- DropdownMenu, and ContextMenu when `context` says so. -->
<script lang="ts">
  import type { MenuItemContent, MenuProps, PlacementProps } from '@flowact/ui';
  import { MENU_CLASS as CLASS, placement } from '@flowact/ui/internal';
  import { Menu, MenuContent, MenuContextTrigger, MenuTrigger } from '@ui-sdk/svelte/menu';
  import type { Snippet } from 'svelte';
  import MenuEntries from './MenuEntries.svelte';

  let {
    context = false,
    trigger,
    item,
    items,
    onSelect,
    disabled,
    side,
    align,
    sideOffset,
    open = $bindable(),
    defaultOpen,
    onOpenChange,
    class: extra,
    ...rest
  }: MenuProps & { context?: boolean; class?: string; trigger: Snippet<[Record<string, unknown>]>; item?: Snippet<[MenuItemContent]> } = $props();
  const Trigger = $derived(context ? MenuContextTrigger : MenuTrigger);
  const place = $derived(context ? {} : (placement({ side, align: align ?? 'start', sideOffset } as PlacementProps) as object));
</script>

<Menu bind:open={() => open as boolean, () => {}} {...{ defaultOpen } as object} onOpenChange={(next: boolean) => {
    open = next;
    onOpenChange?.(next);
  }}>
  <Trigger {...disabled ? { disabled } : {}}>
    {#snippet render({ props }: { props: object })}{@render trigger(props as Record<string, unknown>)}{/snippet}
  </Trigger>
  <MenuContent {...rest} {...place} class={[CLASS.menu, extra]}><MenuEntries {items} {onSelect} {item} /></MenuContent>
</Menu>
