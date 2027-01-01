<!-- Beside icons alone, the rows under a row stand in a menu. -->
<script lang="ts">
  import type { SidebarItem } from '@flowact/ui';
  import { flyoutEntries, SIDEBAR_CLASS as CLASS, sidebarName } from '@flowact/ui/internal';
  import type { Snippet } from 'svelte';
  import Menu from './Menu.svelte';
  import Tooltip from './Tooltip.svelte';

  const { item, current, away, go, children }: { item: SidebarItem<unknown>; current: boolean; away: 'start' | 'end'; go: (item: SidebarItem<unknown>, event: Event) => void; children: Snippet } = $props();
  let open = $state(false);
</script>

<div class="fs-side-line">
  <Menu {open} onOpenChange={(next) => (open = next)} side={away} items={flyoutEntries(item, (one, event) => (go(one, event), (open = false)))}>
    {#snippet trigger(props)}
      <Tooltip {...props} text={sidebarName(item)} purpose="name" side={away} delay={0}>
        {#snippet trigger(given)}<button {...given} type="button" class={CLASS.row} aria-current={current ? 'page' : undefined}>{@render children()}</button>{/snippet}
      </Tooltip>
    {/snippet}
  </Menu>
</div>
