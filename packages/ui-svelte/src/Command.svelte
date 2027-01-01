<!-- A search field over a list of actions and pages that stays open. In a window of its own it is `CommandDialog`. -->
<script lang="ts">
  import { buttonAttrs, type CommandItem, type CommandProps } from '@flowact/ui';
  import { COMMAND_CLASS as CLASS, COMMAND_MESSAGES, commandRows, commandStatus, mountCommand, mountPrevious, mountSearch, runCommand } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { Command, CommandEmpty, CommandInput, CommandList, CommandStatus, createCommandController } from '@ui-sdk/svelte/command';
  import type { Snippet } from 'svelte';
  import CommandRows from './CommandRows.svelte';

  let { items, emptyItems, label, onSelect, query = $bindable(), defaultQuery, onQueryChange, pages = $bindable(), defaultPages, onPagesChange, filter, status, onLoadMore, loop, messages: said, item, footer, class: extra, ...rest }: CommandProps & { item?: Snippet<[CommandItem]>; footer?: Snippet; class?: string } = $props();
  const messages = $derived.by(useMessages('command', () => said));
  const controller = createCommandController();
  const words = $derived({ ...COMMAND_MESSAGES, ...messages });
  const root = $derived({ items, emptyItems, defaultQuery, defaultPages, filter, status, onLoadMore, loop: loop !== false } as object);
</script>

<Command
  {...rest}
  {...root}
  {controller}
  bind:query={() => query as string, () => {}}
  bind:pages={() => pages as string[], () => {}}
  onQueryChange={(next: string) => {
    query = next;
    onQueryChange?.(next);
  }}
  onPagesChange={(next: string[]) => {
    pages = next;
    onPagesChange?.(next);
  }}
  onAction={(value: string) => runCommand({ items, ...(emptyItems && { emptyItems }) }, value, onSelect)}
  class={[CLASS.root, extra]}
>
  {#snippet children(state)}
    <div class={CLASS.head} {@attach mountCommand}>
      {#if state.page === null}
        <span class="fs-icon fs-icon-slot" {@attach mountSearch}></span>
      {:else}
        <button {...buttonAttrs({ variant: 'ghost', size: 'xs', label: words.back })} class="fs-btn" onclick={() => (controller.pop(), controller.focus())}><span class="fs-icon fs-icon-slot" {@attach mountPrevious}></span></button>
      {/if}
      <CommandInput class={CLASS.input} aria-label={label} placeholder={words.placeholder} />
    </div>
    <CommandStatus class={CLASS.status}>{#if status === 'loading'}<span class="fs-spinner" data-size="sm" aria-hidden="true"></span>{/if}{commandStatus(status, messages)}</CommandStatus>
    {#if status !== 'error' && status !== 'loading'}<CommandEmpty class={CLASS.status}>{words.empty}</CommandEmpty>{/if}
    <CommandList class={CLASS.list}>
      {#snippet children(list)}<CommandRows items={commandRows(list.items)} {item} />{/snippet}
    </CommandList>
    <div class={CLASS.foot}>{@render footer?.()}</div>
  {/snippet}
</Command>
