<script lang="ts">
  import type { SidebarAction } from '@flowact/ui';
  import { mountMore, mountSvg, SIDEBAR_CLASS as CLASS } from '@flowact/ui/internal';
  import Button from './Button.svelte';
  import Menu from './Menu.svelte';

  const { action }: { action: SidebarAction } = $props();
</script>

{#snippet button(props: object)}
  <Button {...props} label={action.label} variant="ghost" size="xs" onPress={() => action.onPress?.()}><span class="fs-icon fs-icon-slot" {@attach action.icon === undefined ? mountMore : mountSvg(action.icon)}></span></Button>
{/snippet}

<span class={action.quiet ? CLASS.quiet : CLASS.action}>
  {#if action.items}<Menu items={action.items} trigger={button} />{:else}{@render button({})}{/if}
</span>
