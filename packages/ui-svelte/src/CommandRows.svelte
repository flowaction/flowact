<!-- The rows of a Command, and of every group in it. -->
<script lang="ts">
  import type { CommandEntry, CommandItem as Item } from '@flowact/ui';
  import { COMMAND_CLASS as CLASS, MENU_CLASS, mountNext, mountSvg, safeHref } from '@flowact/ui/internal';
  import { CommandGroup, CommandGroupLabel, CommandItem, CommandItemText, CommandSeparator, CommandShortcut } from '@ui-sdk/svelte/command';
  import type { Snippet } from 'svelte';
  import Self from './CommandRows.svelte';

  const { items, item: custom }: { items: readonly CommandEntry[]; item: Snippet<[Item]> | undefined } = $props();
</script>

{#snippet row(item: Item)}
  {#if item.icon !== undefined}<span class={MENU_CLASS.icon} {@attach mountSvg(item.icon)}></span>{/if}
  <span class={MENU_CLASS.label}>
    {#if custom}{@render custom(item)}{:else}<CommandItemText />{/if}
    {#if item.description !== undefined}<span class="fs-item-desc">{item.description}</span>{/if}
  </span>
  {#if item.shortcut !== undefined}<CommandShortcut class={MENU_CLASS.shortcut} aria-hidden="true" />{/if}
  {#if item.items}<span class={MENU_CLASS.end} {@attach mountNext}></span>{/if}
{/snippet}

{#each items as entry, index (entry.type === 'separator' || entry.type === 'group' ? index : entry.value)}
  {#if entry.type === 'separator'}
    <CommandSeparator class={MENU_CLASS.separator} />
  {:else if entry.type === 'group'}
    <CommandGroup class={MENU_CLASS.group}>
      <CommandGroupLabel class={MENU_CLASS.groupLabel}>{entry.label}</CommandGroupLabel>
      <Self items={entry.items} item={custom} />
    </CommandGroup>
  {:else}
    {@const own = { value: entry.value, label: entry.label, disabled: entry.disabled, shortcut: entry.shortcut, keywords: entry.keywords && [...entry.keywords], class: CLASS.item } as object}
    {#if entry.href !== undefined && !entry.disabled}
      <CommandItem {...own}>
        {#snippet render({ props })}<a {...props as object} href={safeHref(entry.href)} target={entry.target}>{@render row(entry)}</a>{/snippet}
      </CommandItem>
    {:else}
      <CommandItem {...own}>{@render row(entry)}</CommandItem>
    {/if}
  {/if}
{/each}
