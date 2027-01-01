<script lang="ts">
  import type { AttachmentProps } from '@flowact/ui';
  import { adoptAttachment, attachmentView, INNER_BUTTON, mountClose } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import AttachmentBody from './AttachmentBody.svelte';

  // Children are buttons of the app, before the one that removes it.
  const { name, detail, src, icon, state, progress, size, orientation, href, messages: said, onOpen, onRemove, class: extra, children, ...rest }: AttachmentProps & { onOpen?: () => void; onRemove?: () => void; children?: Snippet; class?: string } & Omit<HTMLAttributes<HTMLDivElement>, 'class' | 'children'> = $props();
  const messages = $derived.by(useMessages('attachment', () => said));
  const own = $derived({ name, detail, src, icon, state, progress, size, orientation, href, messages });
  const view = $derived(attachmentView(own));
</script>

<div {...rest} {...view.attrs} class={[view.class, extra]} {@attach adoptAttachment}>
  <AttachmentBody {...own} {onOpen} />
  {#if children || onRemove}
    <span class="fs-attach-end">
      {@render children?.()}
      {#if onRemove}
        <button type="button" class="fs-btn" {...INNER_BUTTON} aria-label={view.remove} onclick={() => onRemove()}><span class="fs-select-chev" {@attach mountClose}></span></button>
      {/if}
    </span>
  {/if}
</div>
