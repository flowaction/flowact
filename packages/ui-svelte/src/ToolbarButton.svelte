<!-- A Button of the toolbar, and the button in the `trigger` snippet of a menu or a popover in it. -->
<script lang="ts">
  import type { ToolbarButtonProps } from '@flowact/ui';
  import { toolLook } from '@flowact/ui/internal';
  import { ToolbarButton } from '@ui-sdk/svelte/toolbar';
  import type { Snippet } from 'svelte';
  import Button from './Button.svelte';

  const { variant, size, tone, disabled, loading, label, onPress, children, ...rest }: ToolbarButtonProps & { onPress?: () => void; children: Snippet } = $props();
  const look = $derived({ ...toolLook({ variant, size } as ToolbarButtonProps), tone, loading, label, onPress } as object);
</script>

<ToolbarButton {...rest} {...disabled ? { disabled } : {}}>
  {#snippet render({ props })}<Button {...props as object} {...look}>{@render children()}</Button>{/snippet}
</ToolbarButton>
