<script lang="ts">
  import type { ResizableHandleProps } from '@flowact/ui';
  import { handleAttrs, mountGrip, RESIZABLE_CLASS as CLASS } from '@flowact/ui/internal';
  import { ResizableHandle } from '@ui-sdk/svelte/resizable';

  const { label, grip, class: extra, ...rest }: ResizableHandleProps & { class?: string } = $props();
</script>

<ResizableHandle {...rest} {...handleAttrs({ label }) as object} class={[CLASS.handle, extra]}>
  {#if grip}<span class={CLASS.grip} {@attach mountGrip}></span>{/if}
</ResizableHandle>
