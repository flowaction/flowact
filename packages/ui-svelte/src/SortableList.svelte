<script lang="ts">
  import type { SortableItem, SortableListProps } from '@flowact/ui';
  import { mountGrip, mountSortable, SORTABLE_LIST_CLASS as CLASS, sortableHandleAttrs, type SortableHandle, type SortableListState } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { onMount, type Snippet, untrack } from 'svelte';

  let { items = $bindable(), label, disabled, messages: said, onChange, children, class: extra, ...rest }: SortableListProps & { onChange?: (items: SortableItem[]) => void; children?: Snippet<[item: SortableItem, index: number]>; class?: string } & Record<string, unknown> = $props();
  const messages = $derived.by(useMessages('sortableList', () => said));
  let root: HTMLDivElement;
  let handle: SortableHandle | undefined;
  const state = () =>
    ({
      items,
      disabled,
      messages,
      onChange: (next: SortableItem[]) => {
        items = next;
        onChange?.(next);
      },
    }) as SortableListState;
  onMount(() => {
    handle = mountSortable(root, state());
    return () => {
      handle?.destroy();
      handle = undefined;
    };
  });
  $effect(() => {
    const next = state();
    untrack(() => handle?.update(next));
  });
</script>

<div {...rest} class={[CLASS.root, extra]} bind:this={root}>
  <ul class={CLASS.list} role="list" aria-label={label}>
    {#each items as item, index (item.value)}
      <li class={CLASS.row}>
        <button type="button" class={CLASS.handle} {...sortableHandleAttrs(item, messages)} disabled={disabled === true || item.disabled === true}><span class="fs-icon-slot" {@attach mountGrip}></span></button>
        <div class={CLASS.body}>{#if children}{@render children(item, index)}{:else}{item.label}{/if}</div>
      </li>
    {/each}
  </ul>
</div>
