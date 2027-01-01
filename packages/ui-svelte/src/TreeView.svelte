<script lang="ts">
  import type { TreeViewProps } from '@flowact/ui';
  import { adoptWith, fromTreeValue, mountTreeForm, TREE_VIEW_MESSAGES, TREE_VIEW_STYLE, toTreeValue, treeAnnouncement, treeClass } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { createTreeController, Tree } from '@ui-sdk/svelte/tree';
  import { untrack, type Component } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import TreeRows from './TreeRows.svelte';

  let {
    items,
    label,
    selection = 'single',
    value = $bindable(),
    defaultValue,
    onChange,
    activation,
    checkable,
    checked = $bindable(),
    defaultChecked,
    onCheckedChange,
    checkStrategy,
    expanded = $bindable(),
    defaultExpanded,
    onExpandedChange,
    expandOnPress,
    loadChildren,
    current,
    onAction,
    disabled,
    keepMounted,
    size,
    lines,
    name,
    messages: said,
    class: extra,
    ...rest
  }: TreeViewProps<string | Component> & { class?: string } & Omit<HTMLAttributes<HTMLDivElement>, keyof TreeViewProps | 'class' | 'children'> = $props();
  const messages = $derived.by(useMessages('treeView', () => said));
  const controller = createTreeController();
  type Value = string | string[] | null | undefined;

  const mount = (el: Element) =>
    untrack(() =>
      mountTreeForm(
        el as HTMLElement,
        () => ({ name, disabled: disabled === true, values: checkable ? controller.getChecked() : fromTreeValue(controller.getValue()) }),
        () => {
          if (checkable) controller.setChecked([...(defaultChecked ?? [])]);
          if (selection !== 'none') controller.setValue(toTreeValue(selection, defaultValue ?? []) ?? null);
        },
      ),
    );
</script>

<Tree
  {...rest as object}
  {...{ defaultValue: toTreeValue(selection, defaultValue), defaultChecked, defaultExpanded, loadChildren, current } as object}
  items={items as never}
  aria-label={label}
  data-size={size === 'md' ? undefined : size}
  class={extra ? `${treeClass(lines)} ${extra}` : treeClass(lines)}
  mode={selection as 'single'}
  activation={activation ?? 'manual'}
  checkable={checkable === true}
  checkStrategy={checkStrategy ?? 'leaf'}
  expandOnPress={expandOnPress !== false}
  disabled={disabled === true}
  keepMounted={keepMounted === true}
  {controller}
  announcement={treeAnnouncement(messages)}
  onAction={(one: string, { event }: { event?: Event }) => void onAction?.(one, event)}
  bind:value={() => toTreeValue(selection, value) as never, ((next: Value) => {
    const chosen = fromTreeValue(next);
    value = chosen;
    onChange?.(chosen);
  }) as never}
  bind:checked={() => checked as string[], (next: string[] | undefined) => {
    checked = next ?? [];
    onCheckedChange?.(next ?? []);
  }}
  bind:expanded={() => expanded as string[], (next: string[] | undefined) => {
    expanded = next ?? [];
    onExpandedChange?.(next ?? []);
  }}
  {@attach adoptWith(...TREE_VIEW_STYLE)}
  {@attach mount}
>
  <TreeRows {items} checkable={checkable === true} failed={messages?.failed ?? TREE_VIEW_MESSAGES.failed} off={disabled === true} />
</Tree>
