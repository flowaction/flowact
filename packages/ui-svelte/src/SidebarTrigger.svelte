<!-- Opens and closes the Sidebar it stands in, from anywhere in its content. With one inside another, `side` says which. -->
<script lang="ts">
  import type { ButtonProps } from '@flowact/ui';
  import { mountSvg, SIDEBAR_ICON } from '@flowact/ui/internal';
  import { getContext, type Snippet } from 'svelte';
  import Button from './Button.svelte';
  import { SIDEBAR, type SidebarAround } from './use-sidebar.ts';

  const { side, label, onPress, children, ...rest }: Omit<ButtonProps, 'type'> & { side?: 'start' | 'end'; label?: string; onPress?: () => void; children?: Snippet } = $props();
  const nearest = getContext<SidebarAround | undefined>(SIDEBAR);
  const around = $derived.by(() => {
    let one = nearest;
    while (side && one && one.side !== side) one = one.outer;
    return one;
  });
</script>

{#if around}
  <Button variant="ghost" {...rest} label={label ?? around.label} aria-expanded={around.state.open} aria-controls={around.controls} onPress={() => (around.toggle(), onPress?.())}>
    {#if children}{@render children()}{:else}<span class="fs-icon fs-icon-slot" {@attach mountSvg(SIDEBAR_ICON)}></span>{/if}
  </Button>
{/if}
