<script lang="ts">
  import { buttonAttrs, CLASS, type ToastApi, type ToasterProps } from '@flowact/ui';
  import { mountClose, mountToast, TOAST_CLASS, TOAST_MESSAGES, toastIcon, toastIconClass, toastRegionClass, toastSide, toastTone } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { Toast, ToastAction, ToastClose, ToastDescription, ToastRegion, ToastTitle } from '@ui-sdk/svelte/toast';
  import { queueOf, type ToastContent } from './toast.ts';

  const { toaster, position, limit = 3, expanded = false, shortcut, messages: said, class: extra, ...native }: ToasterProps & { toaster?: ToastApi<ToastContent>; class?: string } & Record<string, unknown> = $props();
  const messages = $derived.by(useMessages('toast', () => said));
  const texts = $derived({ ...TOAST_MESSAGES, ...messages });
  const cls = $derived(toastRegionClass(position));
</script>

<ToastRegion
  aria-label={texts.region}
  {...native}
  class={extra ? `${cls} ${extra}` : cls}
  toaster={queueOf(toaster) as never}
  {...toastSide(position)}
  maxVisible={limit}
  {expanded}
  {...(shortcut !== undefined ? { shortcut: shortcut || null } : {})}
  pendingAnnouncement={texts.pending}
>
  {#snippet children(item)}
    {@const tone = toastTone(item.type)}
    <Toast class={TOAST_CLASS} data-tone={tone}>
      {#key tone}{#if tone}<span class={toastIconClass(tone)} aria-hidden="true" {@attach toastIcon(tone)}></span>{/if}{/key}
      <div class="fs-toast-text" {@attach mountToast}>
        <ToastTitle class="fs-toast-title" />
        <ToastDescription class="fs-toast-desc" />
      </div>
      {#if item.action}<ToastAction class={CLASS.button} {...buttonAttrs({ size: 'xs' })} />{/if}
      {#if item.dismissible !== false}
        <ToastClose class="{CLASS.button} fs-toast-close" {...buttonAttrs({ size: 'xs', variant: 'ghost' })} data-icon="" aria-label={texts.close}><span {@attach mountClose}></span></ToastClose>
      {/if}
    </Toast>
  {/snippet}
</ToastRegion>
