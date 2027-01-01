<!-- Buttons, toggles, menus and fields with one tab stop. `Toggle` and `ToggleGroup` join by themselves. -->
<script lang="ts">
  import type { ToolbarProps } from '@flowact/ui';
  import { adoptWith, TOOLBAR_CLASS, TOOLBAR_STYLE, toolbarAttrs } from '@flowact/ui/internal';
  import { Toolbar } from '@ui-sdk/svelte/toolbar';
  import type { Snippet } from 'svelte';

  const { label, variant, orientation, loop, disabled, class: extra, children, ...rest }: ToolbarProps & { class?: string; children?: Snippet } = $props();
</script>

<Toolbar {...rest} {...toolbarAttrs({ label, variant } as ToolbarProps) as object} {...{ orientation, loop, disabled } as object} class={[TOOLBAR_CLASS.root, extra]} {@attach adoptWith(...TOOLBAR_STYLE)}>
  {@render children?.()}
</Toolbar>
