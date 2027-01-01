<script lang="ts">
  import type { TabsProps } from '@flowact/ui';
  import { adoptWith, TABS_STYLE, tabsAttrs, tabsClass } from '@flowact/ui/internal';
  import { Tabs, TabsList, TabsTab } from '@ui-sdk/svelte/tabs';
  import { setContext, type Component, type Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import TabContent from './TabContent.svelte';

  // The row of tabs from `items`, and a `TabPanel` for each as its children.
  let { items, label, value = $bindable(), defaultValue, onChange, orientation, activation, keepMounted, loop, variant, size, class: extra, children, ...rest }: TabsProps<string | Component> & { children?: Snippet; class?: string } & Omit<HTMLAttributes<HTMLDivElement>, keyof TabsProps | 'class' | 'children'> = $props();
  setContext('fs-tabs', () => keepMounted === true);
</script>

<Tabs
  {...rest as object}
  {...{ defaultValue } as object}
  orientation={orientation ?? 'horizontal'}
  activation={activation ?? 'automatic'}
  loop={loop !== false}
  class={extra ? `${tabsClass(orientation)} ${extra}` : tabsClass(orientation)}
  bind:value={() => value as string | null, (next: string | null | undefined) => {
    if (typeof next !== 'string') return;
    value = next;
    onChange?.(next);
  }}
  {@attach adoptWith(...TABS_STYLE)}
>
  <TabsList class="fs-tabs" {...tabsAttrs({ label, ...(variant && { variant }), ...(size && { size }) })}>
    {#each items as item (item.value)}
      <TabsTab value={item.value} disabled={item.disabled ?? false} class="fs-tab"><TabContent {item} /></TabsTab>
    {/each}
  </TabsList>
  {@render children?.()}
</Tabs>
