<!-- Dialog, and Sheet when `side` says so. -->
<script lang="ts">
  import type { DialogProps, SheetSide } from '@flowact/ui';
  import { closeAttrs, DIALOG_CLASS as CLASS, mountClose, mountDialog, openDetails, windowAttrs } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { createDialogController, Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@ui-sdk/svelte/dialog';
  import type { Snippet } from 'svelte';

  let {
    trigger,
    children,
    footer,
    title,
    hideTitle,
    description,
    size,
    side,
    closeButton,
    closeOnOutsidePress,
    modal,
    initialFocus,
    finalFocus,
    messages: said,
    open = $bindable(),
    defaultOpen,
    onOpenChange,
    class: extra,
    ...rest
  }: DialogProps & { side?: SheetSide; class?: string; trigger?: Snippet<[Record<string, unknown>]>; children?: Snippet<[() => void]>; footer?: Snippet<[() => void]> } = $props();
  const messages = $derived.by(useMessages('close', () => said));

  const controller = createDialogController();
  const close = () => void controller.close();
</script>

<!-- The app holds `open`: it is read here and never written, so an app that keeps it keeps the dialog. -->
<Dialog bind:open={() => open as boolean, () => {}} {...{ defaultOpen, modal, closeOnOutsidePress } as object} {controller} onOpenChange={(next: boolean, details: { reason: string }) => {
    open = next;
    onOpenChange?.(next, openDetails(details));
  }}>
  {#if trigger}
    <DialogTrigger>
      {#snippet render({ props })}{@render trigger(props)}{/snippet}
    </DialogTrigger>
  {/if}
  <DialogContent {...rest} {...windowAttrs({ size, side })} {...{ initialFocus, finalFocus } as object} class={[side ? CLASS.sheet : CLASS.dialog, extra]}>
    <div class={CLASS.head}>
      <DialogTitle class={[CLASS.title, hideTitle && CLASS.hidden]}>{title}</DialogTitle>
      {#if description !== undefined}<DialogDescription class={CLASS.description}>{description}</DialogDescription>{/if}
    </div>
    <div class={CLASS.body} {@attach mountDialog}>{@render children?.(close)}</div>
    <div class={CLASS.foot}>{@render footer?.(close)}</div>
    <!-- Last, so focus on opening goes to the content first. -->
    {#if closeButton !== false}
      <DialogClose {...closeAttrs(messages) as object} type="button" class={CLASS.close}><span class="fs-icon-slot" {@attach mountClose}></span></DialogClose>
    {/if}
  </DialogContent>
</Dialog>
