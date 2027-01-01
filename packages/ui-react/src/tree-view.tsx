'use client';

import { useMessages } from '@flowact/react/language';
import { mountCheck, type TreeViewItem as Item, type TreeViewProps } from '@flowact/ui';
import { adoptWith, fromTreeValue, mountMinus, mountNext, mountTreeForm, TREE_VIEW_MESSAGES, TREE_VIEW_STYLE, toTreeValue, treeAnnouncement, treeClass, safeHref } from '@flowact/ui/internal';
import { createTreeController, Tree, TreeGroup, TreeItem, TreeItemCheckbox, TreeItemIndicator, TreeItemLabel } from '@ui-sdk/react/tree';
import { type ComponentPropsWithRef, type ReactNode, useState } from 'react';
import { takesRef } from './compat.ts';
import { ItemIcon } from './item-icon.tsx';
import { useMount } from './use-mount.ts';

/** `icon` is SVG path data or trusted markup as text, or an element such as an icon component. */
export type TreeViewItem = Item<ReactNode>;

type Native = Omit<ComponentPropsWithRef<'div'>, keyof TreeViewProps | 'children'> & { [data: `data-${string}`]: unknown };
const adopt = adoptWith(...TREE_VIEW_STYLE);

const rows = (items: readonly TreeViewItem[], checkable: boolean, failed: string, off: boolean): ReactNode =>
  items.map((item) => (
    <TreeItem key={item.value} value={item.value} label={item.label} branch={item.children !== undefined} disabled={item.disabled ?? false} className="fs-tree-item">
      <TreeItemLabel className="fs-item fs-tree-row" {...(item.href !== undefined && !item.disabled && !off && { render: <a href={safeHref(item.href)} /> })}>
        {item.children && (
          <TreeItemIndicator className="fs-tree-toggle">
            <span className="fs-tree-arrow" ref={mountNext} />
            <span className="fs-spinner" data-size="sm" />
          </TreeItemIndicator>
        )}
        {checkable && (
          <TreeItemCheckbox className="fs-check">
            <span className="is-on" ref={mountCheck} />
            <span className="is-mixed" ref={mountMinus} />
          </TreeItemCheckbox>
        )}
        <ItemIcon icon={item.icon} />
        <span className="fs-tree-text">{item.label}</span>
        {item.children && <span className="fs-tree-failed">{failed}</span>}
      </TreeItemLabel>
      {item.children && item.children.length > 0 && <TreeGroup className="fs-tree-group">{rows(item.children, checkable, failed, off)}</TreeGroup>}
    </TreeItem>
  ));

export const TreeView = /* @__PURE__ */ takesRef(function TreeView({
  items,
  label,
  selection,
  value,
  defaultValue,
  onChange,
  activation,
  checkable,
  checked,
  defaultChecked,
  onCheckedChange,
  checkStrategy,
  expanded,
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
  className,
  ref,
  ...rest
}: TreeViewProps<ReactNode> & Native) {
  const messages = useMessages('treeView', said);
  const mode = selection ?? 'single';
  const cls = treeClass(lines);
  const [form] = useState(() => {
    const controller = createTreeController();
    // Refreshed by every render, read only when the form is.
    const now = { name, checkable, disabled, reset: () => {} };
    const mount = (el: HTMLElement) => {
      adopt(el);
      return mountTreeForm(el, () => ({ name: now.name, disabled: now.disabled === true, values: now.checkable ? controller.getChecked() : fromTreeValue(controller.getValue()) }), () => now.reset());
    };
    return { controller, now, mount };
  });
  Object.assign(form.now, {
    name,
    checkable,
    disabled,
    reset: () => {
      if (checkable) form.controller.setChecked([...(defaultChecked ?? [])]);
      if (mode !== 'none') form.controller.setValue(toTreeValue(mode, defaultValue ?? []) ?? null);
    },
  });
  return (
    <Tree
      {...(rest as object)}
      {...({ value: toTreeValue(mode, value), defaultValue: toTreeValue(mode, defaultValue), checked, defaultChecked, expanded, defaultExpanded, loadChildren, current } as object)}
      items={items as never}
      aria-label={label}
      data-size={size === 'md' ? undefined : size}
      className={className ? `${cls} ${className}` : cls}
      mode={mode}
      activation={activation ?? 'manual'}
      checkable={checkable === true}
      checkStrategy={checkStrategy ?? 'leaf'}
      expandOnPress={expandOnPress !== false}
      disabled={disabled === true}
      keepMounted={keepMounted === true}
      controller={form.controller}
      announcement={treeAnnouncement(messages)}
      onValueChange={(next: string | string[] | null) => onChange?.(fromTreeValue(next))}
      onCheckedChange={(next: string[]) => onCheckedChange?.(next)}
      onExpandedChange={(next: string[]) => onExpandedChange?.(next)}
      onAction={(one: string, { event }: { event?: Event }) => void onAction?.(one, event)}
      ref={useMount(form.mount, ref as never) as never}
    >
      {rows(items, checkable === true, messages?.failed ?? TREE_VIEW_MESSAGES.failed, disabled === true)}
    </Tree>
  );
});
