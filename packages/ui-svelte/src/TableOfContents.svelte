<!-- Links to the headings of a long page, with the one the reader is at marked. -->
<script lang="ts">
  import type { TableOfContentsProps } from '@flowact/ui';
  import { CONTENTS_CLASS as CLASS, CONTENTS_LABEL, CONTENTS_START, contentsAttrs, mountContents, pressContents } from '@flowact/ui/internal';
  import { onMount, untrack } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  const { target, headings, items, offset, label = CONTENTS_LABEL, onNavigate, class: extra, ...rest }: TableOfContentsProps & { class?: string } & Omit<HTMLAttributes<HTMLElement>, 'class' | 'children'> = $props();
  let nav: HTMLElement;
  let view = $state.raw(CONTENTS_START);
  let handle: ReturnType<typeof mountContents> | undefined;
  const rows = $derived(items ?? view.items);
  const options = () => ({ target, headings, items, offset });
  onMount(() => {
    handle = mountContents(nav, options, (next) => (view = next));
    return () => handle?.stop();
  });
  $effect(() => {
    options();
    untrack(() => handle?.update());
  });
</script>

<nav {...rest} bind:this={nav} aria-label={label} hidden={!rows.length} class={[CLASS.root, extra]}>
  <ul class={CLASS.list}>
    {#each rows as item (item.id)}
      <li><a {...contentsAttrs(item, view.current)} class={CLASS.link} onclick={(event) => pressContents(item.id, event, onNavigate, (id) => handle?.press(id))}>{item.label}</a></li>
    {/each}
  </ul>
</nav>
