<!-- The rows of a menu, and of every group and submenu in it. -->
<script lang="ts">
  import { mountCheck, type MenuActionEntry, type MenuEntry, type MenuItemContent } from '@flowact/ui';
  import { chooseItem, MENU_CLASS as CLASS, menuKey, mountSvg, mountMenu, mountShortcut, mountNext, safeHref } from '@flowact/ui/internal';
  import { ariaKeyshortcuts, formatShortcut } from '@ui-sdk/core';
  import {
    MenuCheckboxItem,
    MenuGroup,
    MenuGroupLabel,
    MenuItem,
    MenuItemIndicator,
    MenuRadioGroup,
    MenuRadioItem,
    MenuSeparator,
    MenuSub,
    MenuSubContent,
    MenuSubTrigger,
  } from '@ui-sdk/svelte/menu';
  import type { Snippet } from 'svelte';
  import Self from './MenuEntries.svelte';

  const { items, onSelect, item: custom }: { items: readonly MenuEntry[]; onSelect: ((value: string, item: MenuActionEntry) => void) | undefined; item: Snippet<[MenuItemContent]> | undefined } = $props();
</script>

{#snippet row(item: MenuItemContent)}
  {#if item.icon !== undefined}<span class={CLASS.icon} {@attach mountSvg(item.icon)}></span>{/if}
  <span class={CLASS.label} {@attach mountMenu}>{#if custom}{@render custom(item)}{:else}{item.label}{/if}</span>
  {#if item.shortcut !== undefined}<span class={CLASS.shortcut} aria-hidden="true" {@attach mountShortcut(item.shortcut, formatShortcut, ariaKeyshortcuts)}></span>{/if}
{/snippet}

{#snippet checked()}
  <span class={CLASS.end}><MenuItemIndicator><span {@attach mountCheck}></span></MenuItemIndicator></span>
{/snippet}

{#each items as item, index (index)}
  {#if item.type === 'separator'}
    <MenuSeparator class={CLASS.separator} />
  {:else if item.type === 'group'}
    <MenuGroup class={CLASS.group}>
      {#if item.label !== undefined}<MenuGroupLabel class={CLASS.groupLabel}>{item.label}</MenuGroupLabel>{/if}
      <Self items={item.items} {onSelect} item={custom} />
    </MenuGroup>
  {:else if item.type === 'submenu'}
    <MenuSub>
      <MenuSubTrigger class={CLASS.item} disabled={item.disabled ?? false}>
        {@render row(item)}
        <span class={CLASS.end}><span {@attach mountNext}></span></span>
      </MenuSubTrigger>
      <MenuSubContent class={CLASS.menu}><Self items={item.items} {onSelect} item={custom} /></MenuSubContent>
    </MenuSub>
  {:else if item.type === 'checkbox'}
    <MenuCheckboxItem
      class={CLASS.item}
      value={menuKey(item)}
      label={item.label}
      bind:checked={() => item.checked as boolean, () => {}}
      {...{ disabled: item.disabled, defaultChecked: item.defaultChecked, closeOnSelect: item.closeOnSelect } as object}
      onCheckedChange={(next: boolean) => item.onCheckedChange?.(next)}
    >
      {@render row(item)}{@render checked()}
    </MenuCheckboxItem>
  {:else if item.type === 'radio'}
    <MenuRadioGroup class={CLASS.group} bind:value={() => item.value as string, () => {}} {...{ defaultValue: item.defaultValue } as object} onValueChange={(next: string) => item.onChange?.(next)}>
      {#if item.label !== undefined}<MenuGroupLabel class={CLASS.groupLabel}>{item.label}</MenuGroupLabel>{/if}
      {#each item.options as option (option.value)}
        <MenuRadioItem class={CLASS.item} value={option.value} label={option.label} {...{ disabled: option.disabled, closeOnSelect: item.closeOnSelect } as object}>
          {@render row(option)}{@render checked()}
        </MenuRadioItem>
      {/each}
    </MenuRadioGroup>
  {:else}
    {@const props = {
      class: item.tone === 'danger' ? CLASS.danger : CLASS.item,
      value: menuKey(item),
      label: item.label,
      disabled: item.disabled,
      closeOnSelect: item.closeOnSelect,
      onSelect: (event: Event) => chooseItem(item, event, onSelect),
    } as object}
    {#if item.href !== undefined && !item.disabled}
      <MenuItem {...props}>
        {#snippet render({ props: given })}<a {...given as object} href={safeHref(item.href)} target={item.target}>{@render row(item)}</a>{/snippet}
      </MenuItem>
    {:else}
      <MenuItem {...props}>{@render row(item)}</MenuItem>
    {/if}
  {/if}
{/each}
