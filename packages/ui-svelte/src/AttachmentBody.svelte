<script lang="ts">
  import type { AttachmentProps } from '@flowact/ui';
  import { attachmentView, mountFileIcon, mountPreview, type Loose, safeHref } from '@flowact/ui/internal';

  // The picture or icon and the text of an attachment, here and in a PromptInput.
  const { preview, onOpen, ...props }: Loose<AttachmentProps> & { preview?: File | undefined; onOpen?: (() => void) | undefined } = $props();
  const view = $derived(attachmentView(props));
</script>

<span class="fs-attach-media">
  {#if props.src}<img src={props.src} alt="" />{:else if preview}<img alt="" {@attach mountPreview(preview)} />{:else}<span class="fs-select-chev" {@attach mountFileIcon(view.icon)}></span>{/if}
</span>
<span class="fs-attach-text">
  {#if props.href !== undefined}
    <a class={view.name} href={safeHref(props.href)} title={props.name}>{props.name}</a>
  {:else if onOpen}
    <button type="button" class={view.name} title={props.name} onclick={() => onOpen()}>{props.name}</button>
  {:else}
    <span class={view.name} title={props.name}>{props.name}</span>
  {/if}
  {#if view.detail}<span class="fs-attach-detail">{view.detail}</span>{/if}
  {#if view.bar}<progress {...view.bar}></progress>{/if}
</span>
