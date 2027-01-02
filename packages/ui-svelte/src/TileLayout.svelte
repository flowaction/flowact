<!-- Cards on a grid that a person moves and sizes. `bind:layout` holds the places, and the children draw the content of a card from its item. -->
<script lang="ts" generics="T extends TileItem">
  import type { TileItem, TileLayoutProps, TilePlace } from '@flowact/ui';
  import { mountGrip, mountMore, mountTiles, TILE_LAYOUT_CLASS as CLASS, TILE_LAYOUT_MESSAGES, tileHandleAttrs, tileListStyle, tileMenu, tilesOf, tileStyle, type TileLayoutHandle } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { onMount, type Snippet, untrack } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import Button from './Button.svelte';
  import Menu from './Menu.svelte';

  let { items, label, layout = $bindable(), defaultLayout, onLayoutChange, columns, rowHeight, readOnly, messages: said, children, class: extra, ...rest }: TileLayoutProps<T> & { children: Snippet<[item: T]>; class?: string } & Omit<HTMLAttributes<HTMLDivElement>, keyof TileLayoutProps | 'class' | 'children'> = $props();
  const messages = $derived.by(useMessages('tileLayout', () => said));
  const css = (style: Record<string, string>) => Object.entries(style).map(([name, value]) => `${name}:${value}`).join(';');
  const drawn = $derived(tilesOf(items, layout ?? defaultLayout, columns));
  let root: HTMLDivElement;
  let handle: TileLayoutHandle | undefined;
  const state = () => ({
    items,
    layout: drawn.layout,
    columns,
    readOnly,
    messages,
    onChange: (next: TilePlace[]) => {
      layout = next;
      onLayoutChange?.(next);
    },
  });
  onMount(() => {
    handle = mountTiles(root, state());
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
  <ul class={CLASS.list} role="list" aria-label={label} style={css(tileListStyle(columns, rowHeight))}>
    {#each drawn.cards as { item, place } (item.id)}
      {@const loose = !readOnly && !item.fixed}
      <li class={CLASS.tile} data-tile={item.id} style={css(tileStyle(place))}>
        <div class={CLASS.head}>
          {#if loose}<button type="button" class={CLASS.handle} {...tileHandleAttrs(item, messages)}><span class="fs-icon-slot" {@attach mountGrip}></span></button>{/if}
          <div class={CLASS.title}>{item.label}</div>
          {#if loose}
            <Menu align="end" items={tileMenu(messages, (step) => handle?.step(item.id, step))}>
              {#snippet trigger(props)}
                <Button {...props} variant="ghost" size="sm" class={CLASS.menu} label={(messages?.arrange ?? TILE_LAYOUT_MESSAGES.arrange)(item.label)}><span class="fs-icon fs-icon-slot" {@attach mountMore}></span></Button>
              {/snippet}
            </Menu>
          {/if}
        </div>
        <div class={CLASS.body}>{@render children(item)}</div>
        {#if loose}<span class={CLASS.corner} aria-hidden="true"></span>{/if}
      </li>
    {/each}
  </ul>
</div>
