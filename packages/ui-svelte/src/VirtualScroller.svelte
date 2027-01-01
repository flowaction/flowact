<script lang="ts">
  import type { VirtualScrollerProps } from '@flowact/ui';
  import { firstRows, mountVirtual, rowAttrs, rowKey, VIRTUAL_CLASS, virtualAttrs, type VirtualHandle } from '@flowact/ui/internal';
  import { type Snippet, tick, untrack } from 'svelte';

  const { items, label, itemKey, estimate, gap, overscan, height, initialIndex, onEndReached, onRangeChange, controller, children, class: extra, ...rest }: VirtualScrollerProps<unknown> & { children: Snippet<[item: unknown, index: number]>; class?: string } & Record<string, unknown> = $props();
  let rows = $state.raw(firstRows(untrack(() => items.length)));
  const shown = $derived(rows.filter((index) => index < items.length));
  let handle: VirtualHandle<unknown> | undefined;
  const own = () =>
    Object.fromEntries(Object.entries({ items, label, itemKey, estimate, gap, overscan, height, initialIndex, onEndReached, onRangeChange, controller }).filter(([, value]) => value !== undefined)) as unknown as VirtualScrollerProps<unknown>;
  // An effect runs once the rows it reads are in the page.
  $effect(() => {
    void shown;
    const next = own();
    untrack(() => handle?.update(next));
  });
  const attach = (el: HTMLElement) =>
    untrack(() => {
      let gone = false;
      let made: VirtualHandle<unknown> | undefined;
      // The rows are its children, and an attachment runs before the effect above.
      void tick().then(() => {
        if (!gone) made = handle = mountVirtual(el, untrack(own), (next) => (rows = next));
      });
      return () => {
        gone = true;
        made?.destroy();
        handle = undefined;
      };
    });
</script>

<div {...virtualAttrs(label)} {...rest} class={[VIRTUAL_CLASS.root, extra]} {@attach attach}>
  <div class={VIRTUAL_CLASS.canvas} role="presentation">
    {#each shown as index (rowKey({ items, ...(itemKey && { itemKey }) }, index))}
      <div {...rowAttrs(index, items.length)} class={VIRTUAL_CLASS.row}>{@render children(items[index], index)}</div>
    {/each}
  </div>
</div>
