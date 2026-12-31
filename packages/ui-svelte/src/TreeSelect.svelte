<script lang="ts">
  import { INNER_BUTTON, inputAttrs, mountChevron, mountClear, mountTreeSelect, TREE_SELECT_CLASS as CLASS, TREE_SELECT_MESSAGES, treeSelectAttrs, treeSelectExpanded, treeSelectTakes, treeSelectText, type TreeSelectHandle, type TreeSelectProps } from '@flowact/ui';
  import { Input } from '@ui-sdk/svelte/input';
  import { type Component, onMount, untrack } from 'svelte';
  import { given } from './given.ts';
  import Popover from './Popover.svelte';
  import TreeView from './TreeView.svelte';

  // The class goes to the box, every other native attribute to the field.
  let {
    items, value = $bindable(), defaultValue = [], onChange, multiple, checkStrategy, leavesOnly, labelFor, defaultExpanded, loadChildren, lines, clearable, placeholder, size, name, form, required, disabled, readOnly, invalid, messages, class: extra, ...rest
  }: TreeSelectProps<string | Component> & { onChange?: (value: string[]) => void; class?: string } & Record<string, unknown> = $props();
  let kept = $state.raw<readonly string[]>(untrack(() => defaultValue));
  let open = $state(false);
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
    handle = mountTreeSelect(root, read, { open: (next) => (open = next), reset: () => put(defaultValue) });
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
  const tree = $derived({ items, ...given({ id: open ? handle?.id : undefined }), label: words.options, ...given({ checkStrategy, loadChildren, lines, messages }) });
</script>

<div class={[CLASS.root, extra]} bind:this={root}>
  <div class={CLASS.field} {...inputAttrs({ size })} data-readonly={readOnly ? '' : undefined}>
    <Input autocomplete="off" {...rest} {...treeSelectAttrs(open, invalid)} {...given({ disabled })} readOnly value={text} placeholder={placeholder ?? words.placeholder} class={CLASS.input} />
    {#if clearable && values.length > 0 && !disabled && !readOnly}
      <button type="button" class="fs-btn" {...INNER_BUTTON} aria-label={words.clear} onclick={() => (put([]), input()?.focus())}><span class="fs-select-chev" {@attach mountClear}></span></button>
    {/if}
    <span class="fs-select-chev" {@attach mountChevron}></span>
  </div>
  <Popover bind:open anchor={{ getBoundingClientRect: () => root.getBoundingClientRect() }} width="trigger" align="start" finalFocus={input} {...{ 'aria-label': words.options } as object} class={CLASS.popup}>
    {#if multiple}
      <TreeView {...tree} selection="none" checkable defaultExpanded={treeSelectExpanded(items, values, defaultExpanded)} bind:checked={() => values, (next: readonly string[]) => put(next)} />
    {:else}
      <TreeView
        {...tree}
        defaultExpanded={treeSelectExpanded(items, values, defaultExpanded)}
        bind:value={() => values, (next: readonly string[]) => void (next[0] !== undefined && takes(next[0]) && put(next))}
        onAction={(one: string) => void (takes(one) && (open = false))}
        expandOnPress={leavesOnly === true}
      />
    {/if}
  </Popover>
</div>
