<script lang="ts">
  import type { TabNavProps } from '@flowact/ui';
  import { mountTabNav, pressTabLink, tabLinkAttrs, tabsAttrs } from '@flowact/ui/internal';
  import type { Component } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import TabContent from './TabContent.svelte';

  const { items, label, value, onNavigate, variant, size, class: extra, ...rest }: TabNavProps<string | Component> & { class?: string } & Omit<HTMLAttributes<HTMLElement>, keyof TabNavProps | 'class' | 'children'> = $props();
</script>

<nav {...rest} {...tabsAttrs({ label, ...(variant && { variant }), ...(size && { size }) })} class={['fs-tabs', extra]} {@attach mountTabNav}>
  {#each items as item (item.value)}
    <a class="fs-tab" {...tabLinkAttrs(item, value)} onclick={(event) => pressTabLink(event, item, onNavigate)}><TabContent {item} /></a>
  {/each}
</nav>
