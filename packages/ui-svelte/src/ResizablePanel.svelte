<script lang="ts">
  import { RESIZABLE_CLASS, type ResizablePanelProps } from '@flowact/ui';
  import { ResizablePanel } from '@ui-sdk/svelte/resizable';
  import type { Snippet } from 'svelte';

  const { class: extra, children, ...rest }: ResizablePanelProps & { class?: string; children?: Snippet } = $props();
</script>

<ResizablePanel {...rest as object} class={[RESIZABLE_CLASS.panel, extra]}>{@render children?.()}</ResizablePanel>
