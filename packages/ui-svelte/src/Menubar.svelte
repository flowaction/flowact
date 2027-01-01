<!-- The menus of an application in a row. -->
<script lang="ts">
  import type { MenubarProps, MenuItemContent } from '@flowact/ui';
  import { adoptWith, MENU_CLASS, MENUBAR_STYLE, menubarTrigger, placement } from '@flowact/ui/internal';
  import { Menu, MenuContent, MenuTrigger } from '@ui-sdk/svelte/menu';
  import { Menubar } from '@ui-sdk/svelte/menubar';
  import type { Snippet } from 'svelte';
  import MenuEntries from './MenuEntries.svelte';

  const { menus, label, orientation, loop, disabled, onSelect, item, class: extra, ...rest }: MenubarProps & { item?: Snippet<[MenuItemContent]>; class?: string } = $props();
</script>

<Menubar {...rest} {...{ orientation, loop, disabled } as object} aria-label={label} class={['fs-menubar', extra]} {@attach adoptWith(...MENUBAR_STYLE)}>
  {#each menus as menu, index (index)}
    <Menu>
      <MenuTrigger {...menubarTrigger as object} class="fs-btn" disabled={menu.disabled ?? false}>{menu.label}</MenuTrigger>
      <MenuContent class={MENU_CLASS.menu} {...placement({ align: 'start' }) as object}><MenuEntries items={menu.items} {onSelect} {item} /></MenuContent>
    </Menu>
  {/each}
</Menubar>
