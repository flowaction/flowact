'use client';

import { INNER_BUTTON, inputAttrs, mountChevron, mountClear, mountTreeSelect, TREE_SELECT_CLASS as CLASS, TREE_SELECT_MESSAGES, treeSelectAttrs, treeSelectExpanded, treeSelectTakes, treeSelectText, type TreeSelectHandle, type TreeSelectProps, type TreeSelectState } from '@flowact/ui';
import { Input as LibInput } from '@ui-sdk/react/input';
import { type ComponentPropsWithRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { given } from './given.ts';
import { Popover } from './popover.tsx';
import { reactAttrs } from './part.tsx';
import { TreeView } from './tree-view.tsx';

type Native = Omit<ComponentPropsWithRef<'input'>, keyof TreeSelectProps | 'onChange' | 'type' | 'children'>;
const NONE: readonly string[] = [];

/** `className` goes to the box, every other native attribute to the field. */
export function TreeSelect({
  items, value, defaultValue = NONE, onChange, multiple, checkStrategy, leavesOnly, labelFor, defaultExpanded, loadChildren, lines, clearable, placeholder, size, name, form, required, disabled, readOnly, invalid, messages, className, ...rest
}: TreeSelectProps<ReactNode> & { onChange?: (value: string[]) => void } & Native) {
  const [kept, keep] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const values = value ?? kept;
  const words = { ...TREE_SELECT_MESSAGES, ...messages };
  const text = treeSelectText({ items, labelFor }, values);
  const root = useRef<HTMLDivElement>(null);
  const handle = useRef<TreeSelectHandle>(undefined);
  const put = (next: readonly string[]) => {
    keep(next);
    onChange?.([...next]);
  };
  const state = { values, text, open, name, form, required, readOnly, reset: () => put(defaultValue) };
  const latest = useRef<TreeSelectState & { reset: () => void }>(state);
  latest.current = state;
  useEffect(() => {
    handle.current = mountTreeSelect(root.current as HTMLElement, () => latest.current, { open: setOpen, reset: () => latest.current.reset() });
    return () => handle.current?.destroy();
  }, []);
  useEffect(() => handle.current?.update());

  const input = () => root.current?.querySelector('input');
  const takes = (one: string) => treeSelectTakes({ items, leavesOnly }, one);
  return (
    <div className={className ? `${CLASS.root} ${className}` : CLASS.root} ref={root}>
      <div className={CLASS.field} {...inputAttrs({ size })} data-readonly={readOnly ? '' : undefined}>
        <LibInput autoComplete="off" {...(rest as object)} {...reactAttrs(treeSelectAttrs(open, invalid))} {...(disabled && { disabled: true })} readOnly value={text} placeholder={placeholder ?? words.placeholder} className={CLASS.input} />
        {clearable && values.length > 0 && !disabled && !readOnly && (
          <button type="button" className="fs-btn" {...(INNER_BUTTON as object)} aria-label={words.clear} onClick={() => (put([]), input()?.focus())}>
            <span className="fs-select-chev" ref={mountClear} />
          </button>
        )}
        <span className="fs-select-chev" ref={mountChevron} />
      </div>
      <Popover open={open} onOpenChange={setOpen} anchor={{ getBoundingClientRect: () => (root.current as HTMLElement).getBoundingClientRect() }} width="trigger" align="start" finalFocus={input} aria-label={words.options} className={CLASS.popup}>
        <TreeView
          id={handle.current?.id}
          items={items}
          label={words.options}
          {...given({ checkStrategy, loadChildren, lines, messages })}
          defaultExpanded={treeSelectExpanded(items, values, defaultExpanded)}
          {...(multiple
            ? { selection: 'none', checkable: true, checked: values, onCheckedChange: put }
            : { value: values, onChange: (next: string[]) => next[0] !== undefined && takes(next[0]) && put(next), onAction: (one: string) => takes(one) && setOpen(false), expandOnPress: leavesOnly === true })}
        />
      </Popover>
    </div>
  );
}
