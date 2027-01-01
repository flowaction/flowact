<script lang="ts">
  import type { ToolbarButtonProps } from '@flowact/ui';
  import { TOOLBAR_CLASS, toolLinkAttrs } from '@flowact/ui/internal';
  import { ToolbarLink } from '@ui-sdk/svelte/toolbar';
  import type { Snippet } from 'svelte';

  const { variant, size, class: extra, children, ...rest }: Pick<ToolbarButtonProps, 'variant' | 'size'> & { class?: string; children?: Snippet } = $props();
</script>

<ToolbarLink {...rest} {...toolLinkAttrs({ variant, size } as ToolbarButtonProps) as object} class={[TOOLBAR_CLASS.link, extra]}>{@render children?.()}</ToolbarLink>
