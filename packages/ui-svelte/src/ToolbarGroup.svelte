<script lang="ts">
  import type { ToolbarGroupProps } from '@flowact/ui';
  import { TOOLBAR_CLASS } from '@flowact/ui/internal';
  import { ToolbarGroup } from '@ui-sdk/svelte/toolbar';
  import type { Snippet } from 'svelte';

  const { label, class: extra, children, ...rest }: ToolbarGroupProps & { class?: string; children?: Snippet } = $props();
</script>

<ToolbarGroup {...rest} aria-label={label} class={[TOOLBAR_CLASS.group, extra]}>{@render children?.()}</ToolbarGroup>
