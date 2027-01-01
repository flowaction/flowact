<!-- The pages of a site in a row, with panels. The `panel` snippet is what the panel of an item with `panel` shows. -->
<script lang="ts">
  import { mountChevron, type NavigationMenuItem as Item, type NavigationMenuProps } from '@flowact/ui';
  import { adoptWith, hasPanel, holdsPage, NAVIGATION_CLASS as CLASS, NAVIGATION_MESSAGES, NAVIGATION_STYLE, navigationKey, navigationTop, watchNarrow } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { NavigationMenu, NavigationMenuContent, NavigationMenuIndicator, NavigationMenuItem, NavigationMenuList, NavigationMenuTrigger, NavigationMenuViewport } from '@ui-sdk/svelte/navigation-menu';
  import { setContext, type Component, type Snippet } from 'svelte';
  import ItemIcon from './ItemIcon.svelte';
  import Link from './NavigationMenuLink.svelte';

  type Entry = Item<string | Component>;
  const { items, label, value, onNavigate, orientation = 'horizontal', collapseBelow = 640, openOnHover, delay, closeDelay, align, indicator, messages: said, panel, class: extra, ...rest }: NavigationMenuProps<string | Component> & { panel?: Snippet<[Entry]>; class?: string } = $props();
  const messages = $derived.by(useMessages('navigationMenu', () => said));

  let narrow = $state(false);
  $effect(() => watchNarrow(collapseBelow, (next) => (narrow = next)));
  setContext('fs-navigation', { value: () => value, go: (key: string, event: Event) => onNavigate?.(key, event) });
  const adopt = adoptWith(...NAVIGATION_STYLE);
  const own = (item: Entry) => ({ ...navigationTop, ...holdsPage(item, value), class: CLASS.trigger, ...(item.href !== undefined && { 'aria-label': (messages?.more ?? NAVIGATION_MESSAGES.more)(item.label), 'data-icon': '' }) }) as object;
</script>

{#snippet links(item: Entry)}
  <div class={CLASS.body}>
    {#if item.links}
      <ul class={CLASS.links} data-columns={item.columns}>
        {#each item.links as link (navigationKey(link))}<li><Link {...link as { href: string }} /></li>{/each}
      </ul>
    {/if}
    {#if item.panel}{@render panel?.(item)}{/if}
  </div>
{/snippet}

{#snippet inside(item: Entry)}
  {#if item.href === undefined}<ItemIcon icon={item.icon} />{item.label}{/if}
  <span class={CLASS.chevron} {@attach mountChevron}></span>
{/snippet}

{#snippet entry(item: Entry)}
  {#if item.href !== undefined && !item.disabled}
    <Link top href={item.href} value={navigationKey(item)} label={item.label} {...{ icon: item.icon, target: item.target } as object} />
  {:else if !hasPanel(item)}
    <button type="button" {...navigationTop} class={CLASS.trigger} disabled><ItemIcon icon={item.icon} />{item.label}</button>
  {/if}
  {#if hasPanel(item)}
    {#if narrow}
      <details class={CLASS.fold}>
        <summary {...own(item)}>{@render inside(item)}</summary>
        {@render links(item)}
      </details>
    {:else}
      <NavigationMenuTrigger {...own(item)}>{@render inside(item)}</NavigationMenuTrigger>
      <NavigationMenuContent class={CLASS.content}>{@render links(item)}</NavigationMenuContent>
    {/if}
  {/if}
{/snippet}

<NavigationMenu {...rest} {...{ openOnHover, delay, closeDelay } as object} orientation={narrow ? 'vertical' : orientation} aria-label={label} class={[CLASS.root, narrow && 'is-narrow', extra]} {@attach adopt}>
  <NavigationMenuList class={CLASS.list}>
    {#each items as item (navigationKey(item))}
      <NavigationMenuItem value={navigationKey(item)} class={CLASS.item}>{@render entry(item)}</NavigationMenuItem>
    {/each}
  </NavigationMenuList>
  {#if indicator && !narrow}<NavigationMenuIndicator class={CLASS.indicator} />{/if}
  {#if !narrow}<NavigationMenuViewport class={CLASS.viewport} sideOffset={8} {...align ? { align } : {}} {@attach adopt} />{/if}
</NavigationMenu>
