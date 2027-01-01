<!-- The navigation of an app beside its content. `header` and `footer` stay in place, and `extra` scrolls after the last row. -->
<script lang="ts">
  import type { SidebarEntry, SidebarItem, SidebarProps, SidebarState } from '@flowact/ui';
  import { entryKey, isCurrent, isExpanded, mountNext, mountSidebar, pressSidebarItem, railAttrs, shellAttrs, SIDEBAR_CLASS as CLASS, SIDEBAR_MESSAGES, SIDEBAR_WIDTH, sidebarName, sidebarRowAttrs, sidebarState, SKELETON_ROWS } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { matchesShortcut } from '@ui-sdk/core';
  import { getContext, setContext, type Component, type Snippet, untrack } from 'svelte';
  import Button from './Button.svelte';
  import Dialog from './Dialog.svelte';
  import ItemIcon from './ItemIcon.svelte';
  import Action from './SidebarAction.svelte';
  import Flyout from './SidebarFlyout.svelte';
  import Tooltip from './Tooltip.svelte';
  import { SIDEBAR, type SidebarAround } from './use-sidebar.ts';

  type Icon = string | Component;
  type Row = SidebarItem<Icon>;
  let {
    items,
    label,
    value,
    onNavigate,
    side = 'start',
    variant,
    collapse,
    open = $bindable(),
    defaultOpen,
    onOpenChange,
    expanded = $bindable(),
    defaultExpanded,
    onExpandedChange,
    resizable,
    width = $bindable(),
    defaultWidth,
    onWidthChange,
    minWidth,
    maxWidth,
    sheetBelow,
    shortcut,
    loading,
    messages: said,
    header,
    footer,
    extra,
    children,
    class: added,
    ...rest
  }: SidebarProps<Icon> & { header?: Snippet<[SidebarState]>; footer?: Snippet<[SidebarState]>; extra?: Snippet<[SidebarState]>; children?: Snippet; class?: string } = $props();
  const messages = $derived.by(useMessages('sidebar', () => said));

  const id = $props.id();
  const words = $derived({ ...SIDEBAR_MESSAGES, ...messages });
  let ownOpen = $state(untrack(() => defaultOpen !== false));
  let ownExpanded = $state.raw(untrack(() => defaultExpanded));
  let ownWidth = $state(untrack(() => defaultWidth ?? SIDEBAR_WIDTH));
  let narrow = $state(false);
  let sheet = $state(false);
  const isOpen = $derived(open ?? ownOpen);
  const chosen = $derived(expanded ?? ownExpanded);
  const size = $derived({ width: width ?? ownWidth, minWidth, maxWidth });
  const icons = $derived(!narrow && sidebarState({ open: isOpen, collapse }) === 'icon');
  const away = $derived(side === 'end' ? 'start' : 'end');
  const shown = $derived({ open: !icons, narrow });

  const change = (next: boolean) => {
    ownOpen = next;
    open = next;
    onOpenChange?.(next);
  };
  const toggle = () => {
    if (narrow) sheet = !sheet;
    else if (collapse !== 'none') change(!isOpen);
  };
  const fold = (key: string, next: boolean) => {
    ownExpanded = { ...chosen, [key]: next };
    expanded = ownExpanded;
    onExpandedChange?.({ ...ownExpanded });
  };
  const go = (item: SidebarItem<unknown>, event: Event) => {
    if (pressSidebarItem(item, event, onNavigate)) sheet = false;
  };
  const press = (item: Row, folds: boolean, shows: boolean) => (event: Event) => {
    if (item.disabled) return event.preventDefault();
    if (folds) fold(item.value, !shows);
    go(item, event);
  };

  // The host is read on every event, so the listeners stay for as long as the shell does.
  const mounted = (shell: HTMLElement) =>
    untrack(() =>
      mountSidebar(
        shell,
        {
          read: () => ({ ...size, side, collapse, open: isOpen, shortcut, sheetBelow }),
          narrow: (next) => {
            narrow = next;
            if (!next) sheet = false;
          },
          toggle,
          open: change,
          resize: (next) => {
            ownWidth = next;
            width = next;
            onWidthChange?.(next);
          },
        },
        matchesShortcut,
      ),
    );

  setContext<SidebarAround>(SIDEBAR, {
    get side() {
      return side;
    },
    get state() {
      return { open: narrow ? sheet : isOpen, narrow };
    },
    get label() {
      return words.toggle;
    },
    controls: id,
    toggle,
    outer: getContext<SidebarAround | undefined>(SIDEBAR),
  });

  /** Rows that follow each other outside a group are one list. */
  const blocks = $derived.by(() => {
    const out: { key: string; entry: SidebarEntry<Icon>; rows?: Row[] }[] = [];
    items.forEach((entry, index) => {
      const last = out.at(-1);
      if (entry.type === 'separator' || entry.type === 'group') out.push({ key: entryKey(entry, index), entry });
      else if (last?.rows) last.rows.push(entry);
      else out.push({ key: entryKey(entry, index), entry, rows: [entry] });
    });
    return out;
  });
</script>

{#snippet inside(item: Row, folds: boolean)}
  {#if item.icon !== undefined}<ItemIcon icon={item.icon} />{:else if icons}<span class={CLASS.letter} aria-hidden="true">{item.label.slice(0, 1)}</span>{/if}
  {#if !icons}<span class={CLASS.text}>{item.label}</span>{/if}
  {#if item.badge !== undefined}<span class={CLASS.badge}>{item.badge}</span>{/if}
  {#if folds}<span class={CLASS.chevron} {@attach mountNext}></span>{/if}
{/snippet}

{#snippet row(item: Row)}
  {@const current = isCurrent(item, value, icons)}
  {@const under = item.items !== undefined && !icons}
  {@const linked = item.href !== undefined}
  {@const shows = under && isExpanded(item, value, chosen)}
  {@const folds = under && !linked}
  {#snippet element(given: object)}
    <svelte:element
      this={linked ? 'a' : 'button'}
      {...given}
      {...sidebarRowAttrs(item, current)}
      class={CLASS.row}
      aria-expanded={folds ? shows : undefined}
      aria-controls={folds && shows ? `${id}-${item.value}` : undefined}
      onclick={press(item, folds, shows)}>{@render inside(item, folds)}</svelte:element
    >
  {/snippet}
  {#if icons && item.items && !item.disabled}
    <Flyout {item} {current} {away} {go}>{@render inside(item, false)}</Flyout>
  {:else}
    <div class="fs-side-line">
      {#if icons}<Tooltip text={sidebarName(item)} purpose="name" side={away} delay={0} trigger={element} />{:else}{@render element({})}{/if}
      {#if under && linked}
        <Button label={words.expand(item.label)} variant="ghost" size="xs" class={CLASS.fold} aria-expanded={shows} onPress={() => fold(item.value, !shows)}><span class={CLASS.chevron} {@attach mountNext}></span></Button>
      {/if}
      {#if !icons && item.action}<Action action={item.action} />{/if}
    </div>
    {#if shows}{@render list(item.items!, `${id}-${item.value}`)}{/if}
  {/if}
{/snippet}

{#snippet list(rows: readonly Row[], listId: string | undefined)}
  <ul class={CLASS.list} id={listId}>
    {#each rows as item (item.value)}<li class={CLASS.item}>{@render row(item)}</li>{/each}
  </ul>
{/snippet}

{#snippet nav(rail: boolean)}
  <nav class={CLASS.side} {id} aria-label={label}>
    <div class={CLASS.head}>{@render header?.(shown)}</div>
    <div class={CLASS.body}>
      {#if loading}
        <div class={CLASS.loading} role="status" aria-label={words.loading}>
          {#each SKELETON_ROWS as one (one)}<div><div class="fs-skeleton" aria-hidden="true" style:width={icons ? '100%' : `${one}%`}></div></div>{/each}
        </div>
      {:else}
        {#each blocks as { key, entry, rows } (key)}
          {#if rows}
            {@render list(rows, undefined)}
          {:else if entry.type === 'separator'}
            <div class={CLASS.separator}></div>
          {:else if entry.type === 'group'}
            {@const own = entry.value ?? entry.label}
            {@const shows = icons || isExpanded(entry, value, chosen)}
            <div class={CLASS.group} role="group" aria-label={icons ? entry.label : undefined} aria-labelledby={icons ? undefined : `${id}-${own}-label`}>
              {#if !icons}
                <div class={CLASS.groupHead}>
                  {#if entry.collapsible}
                    <button type="button" class={CLASS.groupLabel} id={`${id}-${own}-label`} aria-expanded={shows} onclick={() => fold(own, !shows)}>{entry.label}<span class={CLASS.chevron} {@attach mountNext}></span></button>
                  {:else}
                    <div class={CLASS.groupLabel} id={`${id}-${own}-label`}>{entry.label}</div>
                  {/if}
                  {#if entry.action}<Action action={entry.action} />{/if}
                </div>
              {/if}
              {#if shows}{@render list(entry.items, undefined)}{/if}
            </div>
          {/if}
        {/each}
      {/if}
      {@render extra?.(shown)}
    </div>
    <div class={CLASS.foot}>{@render footer?.(shown)}</div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    {#if rail}<div class={CLASS.rail} tabindex="0" {...railAttrs({ ...size, messages, controls: id })}></div>{/if}
  </nav>
{/snippet}

<div {...rest} {...shellAttrs({ side, variant, collapse, sheetBelow, open: isOpen, narrow })} class={[CLASS.shell, added]} style:--fs-side-width={`${size.width}px`} {@attach mounted}>
  {#if !narrow}{@render nav(resizable === true)}{/if}
  <div class={CLASS.main}>{@render children?.()}</div>
  {#if narrow}
    <Dialog open={sheet} onOpenChange={(next) => (sheet = next)} title={label} hideTitle {side} size="sm" messages={{ close: words.close }}>{@render nav(false)}</Dialog>
  {/if}
</div>
