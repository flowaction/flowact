<script lang="ts">
  import { mountCheck, type ToggleGroupProps } from '@flowact/ui';
  import { adoptWith, TOGGLE_STYLE, toggleGroupAttrs, toggleGroupClass, toggleItemAttrs, toggleItemClass } from '@flowact/ui/internal';
  import { Toggle, ToggleGroup } from '@ui-sdk/svelte/toggle';
  import type { Component } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import ItemIcon from './ItemIcon.svelte';

  let { items, label, value = $bindable(), defaultValue, onChange, multiple, emptiable, orientation, spacing, variant, size, iconOnly, class: extra, ...rest }: ToggleGroupProps<string | Component> & { class?: string } & Omit<HTMLAttributes<HTMLDivElement>, keyof ToggleGroupProps | 'class' | 'children'> = $props();
  const look = $derived({ label, ...(variant && { variant }), ...(size && { size }), ...(spacing && { spacing }), iconOnly: iconOnly === true });
</script>

<ToggleGroup
  {...rest as object}
  {...toggleGroupAttrs(look)}
  {...{ defaultValue } as object}
  multiple={multiple === true}
  deselectable={emptiable !== false}
  orientation={orientation ?? 'horizontal'}
  class={extra ? `${toggleGroupClass(look)} ${extra}` : toggleGroupClass(look)}
  bind:value={() => value as string[], (next: string[] | undefined) => {
    value = next ?? [];
    onChange?.(next ?? []);
  }}
  {@attach adoptWith(...TOGGLE_STYLE)}
>
  {#each items as item (item.value)}
    <Toggle value={item.value} disabled={item.disabled ?? false} class={toggleItemClass(look)} {...toggleItemAttrs(look, item)}
      >{#if variant === 'segmented'}<span class="fs-seg-check" {@attach mountCheck}></span>{/if}<ItemIcon icon={item.icon} />{#if !(iconOnly && item.icon !== undefined)}{item.label}{/if}</Toggle
    >
  {/each}
</ToggleGroup>
