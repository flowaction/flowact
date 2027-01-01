<script lang="ts">
  import { mountChevron, type TreeSelectProps } from '@flowact/ui';
  import { INNER_BUTTON, inputAttrs, mountClear, mountSearch, mountTreeSearch, mountTreeSelect, TREE_SELECT_CLASS as CLASS, TREE_SELECT_MESSAGES, treeSearch, treeSearchStatus, treeSelectAttrs, treeSelectExpanded, treeSelectMerge, treeSelectTakes, treeSelectText, type TreeSelectHandle } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { Input } from '@ui-sdk/svelte/input';
  import { type Component, onMount, untrack } from 'svelte';
  import { given } from './given.ts';
  import Popover from './Popover.svelte';
  import TreeView from './TreeView.svelte';

  // The class goes to the box, every other native attribute to the field.
  let {
    items, value = $bindable(), defaultValue = [], onChange, multiple, checkStrategy, searchable, leavesOnly, labelFor, defaultExpanded, loadChildren, lines, clearable, placeholder, size, name, form, required, disabled, readOnly, invalid, messages: said, class: extra, ...rest
  }: TreeSelectProps<string | Component> & { onChange?: (value: string[]) => void; class?: string } & Record<string, unknown> = $props();
  const messages = $derived.by(useMessages('treeSelect', () => said));
  let kept = $state.raw<readonly string[]>(untrack(() => defaultValue));
  let open = $state(false);
  let query = $state('');
  const values = $derived(value ?? kept);
  const words = $derived({ ...TREE_SELECT_MESSAGES, ...messages });
  const text = $derived(treeSelectText({ items, labelFor }, values));
  let root: HTMLDivElement;
  let handle: TreeSelectHandle | undefined;
  const put = (next: readonly string[]) => {
    kept = next;
    value = next;
    onChange?.([...next]);
  };
  const read = () => ({ values, text, open, name, form, required, readOnly });
  onMount(() => {
    handle = mountTreeSelect(root, read, { open: (next) => ((query = next ? '' : query), (open = next)), reset: () => put(defaultValue) });
    return () => {
      handle?.destroy();
      handle = undefined;
    };
  });
  $effect(() => {
    read();
    void disabled;
    untrack(() => handle?.update());
  });
  const input = () => root.querySelector('input');
  const takes = (one: string) => treeSelectTakes({ items, leavesOnly }, one);
  const found = $derived(searchable && query.trim() !== '' ? treeSearch(items, query) : undefined);
  const strategy = $derived(found && checkStrategy !== 'independent' ? 'leaf' : checkStrategy);
  const check = (next: readonly string[]) => put(found && checkStrategy !== 'independent' ? treeSelectMerge(items, found.items, values, next, checkStrategy) : next);
  const opened = () => found?.expanded ?? treeSelectExpanded(items, values, defaultExpanded);
  const tree = $derived({ items: found?.items ?? items, ...given({ id: open ? handle?.id : undefined }), label: words.options, ...given({ checkStrategy: strategy, loadChildren, lines, messages }) });
</script>

{#snippet all()}
  {#if multiple}
    <TreeView {...tree} selection="none" checkable defaultExpanded={opened()} bind:checked={() => values, check} />
  {:else}
    <TreeView
      {...tree}
      defaultExpanded={opened()}
      bind:value={() => values, (next: readonly string[]) => void (next[0] !== undefined && takes(next[0]) && put(next))}
      onAction={(one: string) => void (takes(one) && (open = false))}
      expandOnPress={leavesOnly === true}
    />
  {/if}
{/snippet}

<div class={[CLASS.root, extra]} bind:this={root}>
  <div class={CLASS.field} {...inputAttrs({ size })} data-readonly={readOnly ? '' : undefined}>
    <Input autocomplete="off" {...rest} {...treeSelectAttrs(open, invalid, searchable)} {...given({ disabled })} readOnly value={text} placeholder={placeholder ?? words.placeholder} class={CLASS.input} />
    {#if clearable && values.length > 0 && !disabled && !readOnly}
      <button type="button" class="fs-btn" {...INNER_BUTTON} aria-label={words.clear} onclick={() => (put([]), input()?.focus())}><span class="fs-select-chev" {@attach mountClear}></span></button>
    {/if}
    <span class="fs-select-chev" {@attach mountChevron}></span>
  </div>
  <Popover bind:open anchor={{ getBoundingClientRect: () => root.getBoundingClientRect() }} width="trigger" align="start" finalFocus={input} {...{ 'aria-label': words.options } as object} class={CLASS.popup}>
    {#if searchable}
      <div class={CLASS.search} {@attach mountTreeSearch}>
        <div class={CLASS.box}>
          <div class={CLASS.group} data-size="sm">
            <span class="fs-icon fs-icon-slot" {@attach mountSearch}></span>
            <!-- Not the kit's Input, which would take the name and the error of a Field around this. -->
            <input type="search" class={CLASS.input} autocomplete="off" aria-label={words.search} bind:value={query} />
          </div>
        </div>
        <div role="status" class={CLASS.status} data-empty={found?.count === 0 ? '' : undefined}>{treeSearchStatus(query, found?.count ?? 0, messages)}</div>
        <div hidden={found?.count === 0}>{#key found && query}{@render all()}{/key}</div>
      </div>
    {:else}
      {@render all()}
    {/if}
  </Popover>
</div>
