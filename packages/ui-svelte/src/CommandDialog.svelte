<!-- A Command in a window, from a shortcut or the button in its `trigger` snippet. -->
<script lang="ts">
  import type { CommandDialogProps, CommandItem } from '@flowact/ui';
  import { listenShortcut } from '@flowact/ui/internal';
  import { matchesShortcut } from '@ui-sdk/core';
  import { onMount, type Snippet } from 'svelte';
  import Command from './Command.svelte';
  import Dialog from './Dialog.svelte';

  let { trigger, shortcut = 'mod+k', closeOnSelect, open = $bindable(), defaultOpen, onOpenChange, onSelect, query = $bindable(), pages = $bindable(), ...rest }: CommandDialogProps & { trigger?: Snippet<[Record<string, unknown>]>; item?: Snippet<[CommandItem]>; footer?: Snippet; class?: string } = $props();
  // svelte-ignore state_referenced_locally
  let own = $state(defaultOpen === true);
  const shows = $derived(open ?? own);
  const change = (next: boolean) => {
    own = next;
    open = next;
    onOpenChange?.(next);
  };
  onMount(() => listenShortcut(() => shortcut, matchesShortcut, () => change(!shows)));
  const run = (value: string, item: CommandItem, own?: unknown) => {
    const result = onSelect?.(value, item);
    if (closeOnSelect !== false) void Promise.all([own, result]).then(() => change(false), () => {});
    return result;
  };
</script>

<Dialog open={shows} onOpenChange={change} title={rest.label} hideTitle closeButton={false} initialFocus="[role=combobox]" {...trigger ? { trigger } : {}}>
  <Command {...rest} bind:query={() => query as string, (next) => (query = next)} bind:pages={() => pages as string[], (next) => (pages = next)} onSelect={run} />
</Dialog>
