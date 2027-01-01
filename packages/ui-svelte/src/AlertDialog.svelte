<script lang="ts">
  import type { AlertDialogProps } from '@flowact/ui';
  import { ALERT_DIALOG_MESSAGES, DIALOG_CLASS as CLASS, mountDialog, openDetails, windowAttrs } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { AlertDialog, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from '@ui-sdk/svelte/alert-dialog';
  import type { Snippet } from 'svelte';
  import Button from './Button.svelte';

  let {
    trigger,
    children,
    media,
    title,
    description,
    size,
    tone,
    onConfirm,
    initialFocus,
    finalFocus,
    messages: said,
    open = $bindable(),
    defaultOpen,
    onOpenChange,
    class: extra,
    ...rest
  }: AlertDialogProps & { class?: string; trigger?: Snippet<[Record<string, unknown>]>; children?: Snippet; media?: Snippet } = $props();
  const messages = $derived.by(useMessages('alertDialog', () => said));
  const words = $derived({ ...ALERT_DIALOG_MESSAGES, ...messages });
</script>

<AlertDialog bind:open={() => open as boolean, () => {}} {...{ defaultOpen } as object} onOpenChange={(next: boolean, details: { reason: string }) => {
    open = next;
    onOpenChange?.(next, openDetails(details));
  }}>
  {#if trigger}
    <AlertDialogTrigger>
      {#snippet render({ props })}{@render trigger(props)}{/snippet}
    </AlertDialogTrigger>
  {/if}
  <AlertDialogContent {...rest} {...windowAttrs({ size, tone })} {...{ initialFocus, finalFocus } as object} class={[CLASS.dialog, extra]}>
    <div class={CLASS.head}>
      <div class={CLASS.media}>{@render media?.()}</div>
      <AlertDialogTitle class={CLASS.title}>{title}</AlertDialogTitle>
      <AlertDialogDescription class={CLASS.description}>{description}</AlertDialogDescription>
    </div>
    <div class={CLASS.body} {@attach mountDialog}>{@render children?.()}</div>
    <div class={CLASS.foot}>
      <AlertDialogClose>
        {#snippet render({ props })}<Button {...props as object}>{words.cancel}</Button>{/snippet}
      </AlertDialogClose>
      <AlertDialogClose action={() => onConfirm?.()}>
        {#snippet render({ props, state })}<Button {...props as object} variant="primary" {...tone ? { tone } : {}} loading={state.pending}>{words.confirm}</Button>{/snippet}
      </AlertDialogClose>
    </div>
  </AlertDialogContent>
</AlertDialog>
