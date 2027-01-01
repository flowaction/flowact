<!-- A Sheet that is dragged: shut, or from one size to the next. -->
<script lang="ts">
  import type { DrawerProps, DrawerSnapPoint } from '@flowact/ui';
  import { closeAttrs, DIALOG_CLASS as WINDOW, DRAWER_CLASS as CLASS, DRAWER_MESSAGES, drawerAttrs, handleMoves, mountClose, mountDrawer, openDetails } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { createDrawerController, Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerDescription, DrawerHandle, DrawerTitle, DrawerTrigger } from '@ui-sdk/svelte/drawer';
  import type { Snippet } from 'svelte';

  let {
    trigger,
    children,
    footer,
    title,
    hideTitle,
    description,
    side = 'bottom',
    size,
    snapPoints,
    snapPoint = $bindable(),
    defaultSnapPoint,
    onSnapPointChange,
    modalAbove,
    handle,
    closeButton,
    closeOnOutsidePress,
    dismissible,
    onDismissAttempt,
    modal,
    initialFocus,
    finalFocus,
    messages: said,
    open = $bindable(),
    defaultOpen,
    onOpenChange,
    class: extra,
    ...rest
  }: DrawerProps & { class?: string; trigger?: Snippet<[Record<string, unknown>]>; children?: Snippet<[() => void]>; footer?: Snippet<[() => void]> } = $props();
  const messages = $derived.by(useMessages('drawer', () => said));

  const controller = createDrawerController();
  const close = () => void controller.close();
  const root = $derived({ defaultOpen, side, snapPoints: snapPoints && [...snapPoints], defaultSnapPoint, modalAbove, modal, closeOnOutsidePress, dismissible } as object);
</script>

<Drawer
  bind:open={() => open as boolean, () => {}}
  bind:snapPoint={() => snapPoint as never, () => {}}
  {...root}
  {controller}
  onOpenChange={(next: boolean, details: { reason: string }) => {
    open = next;
    onOpenChange?.(next, openDetails(details));
  }}
  onSnapPointChange={(next: unknown) => {
    snapPoint = next as DrawerSnapPoint;
    onSnapPointChange?.(next as DrawerSnapPoint);
  }}
  onDismissAttempt={() => onDismissAttempt?.()}
>
  {#if trigger}
    <DrawerTrigger>
      {#snippet render({ props })}{@render trigger(props)}{/snippet}
    </DrawerTrigger>
  {/if}
  <DrawerBackdrop class={CLASS.backdrop} />
  <DrawerContent {...rest} {...drawerAttrs({ size, snapPoints })} {...{ initialFocus, finalFocus } as object} class={[CLASS.drawer, extra]}>
    {#if handle !== false}
      {#if handleMoves(snapPoints)}
        <DrawerHandle class={CLASS.handle} aria-label={messages?.resize ?? DRAWER_MESSAGES.resize} />
      {:else}
        <div class={CLASS.handle} aria-hidden="true"></div>
      {/if}
    {/if}
    <div class={WINDOW.head}>
      <DrawerTitle class={[WINDOW.title, hideTitle && WINDOW.hidden]}>{title}</DrawerTitle>
      {#if description !== undefined}<DrawerDescription class={WINDOW.description}>{description}</DrawerDescription>{/if}
    </div>
    <div class={WINDOW.body} {@attach mountDrawer}>{@render children?.(close)}</div>
    <div class={WINDOW.foot}>{@render footer?.(close)}</div>
    {#if closeButton}
      <DrawerClose {...closeAttrs(messages) as object} type="button" class={WINDOW.close}><span class="fs-icon-slot" {@attach mountClose}></span></DrawerClose>
    {/if}
  </DrawerContent>
</Drawer>
