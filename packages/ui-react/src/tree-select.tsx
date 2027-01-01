'use client';

import { useMessages } from '@flowact/react/language';
import { mountChevron, type TreeSelectProps } from '@flowact/ui';
import { INNER_BUTTON, inputAttrs, mountClear, mountSearch, mountTreeSearch, mountTreeSelect, TREE_SELECT_CLASS as CLASS, TREE_SELECT_MESSAGES, treeSearch, treeSearchStatus, treeSelectAttrs, treeSelectExpanded, treeSelectMerge, treeSelectTakes, treeSelectText, type TreeSelectHandle, type TreeSelectState } from '@flowact/ui/internal';
import { Input as LibInput } from '@ui-sdk/react/input';
import { type ComponentPropsWithRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { takesRef } from './compat.ts';
import { given } from './given.ts';
import { Popover } from './popover.tsx';
import { reactAttrs } from './part.tsx';
import { TreeView } from './tree-view.tsx';

type Native = Omit<ComponentPropsWithRef<'input'>, keyof TreeSelectProps | 'onChange' | 'type' | 'children'>;
const NONE: readonly string[] = [];

/** `className` goes to the box, every other native attribute to the field. */
export const TreeSelect = /* @__PURE__ */ takesRef(function TreeSelect({
  items, value, defaultValue = NONE, onChange, multiple, checkStrategy, searchable, leavesOnly, labelFor, defaultExpanded, loadChildren, lines, clearable, placeholder, size, name, form, required, disabled, readOnly, invalid, messages: said, className, ...rest
}: TreeSelectProps<ReactNode> & { onChange?: (value: string[]) => void } & Native) {
  const messages = useMessages('treeSelect', said);
  const [kept, keep] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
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
    handle.current = mountTreeSelect(root.current as HTMLElement, () => latest.current, { open: (next) => (next && setQuery(''), setOpen(next)), reset: () => latest.current.reset() });
    return () => handle.current?.destroy();
  }, []);
  useEffect(() => handle.current?.update());

  const input = () => root.current?.querySelector('input');
  const takes = (one: string) => treeSelectTakes({ items, leavesOnly }, one);
  const found = searchable && query.trim() !== '' ? treeSearch(items, query) : undefined;
  const checks = found && checkStrategy !== 'independent' ? { strategy: 'leaf' as const, put: (next: string[]) => put(treeSelectMerge(items, found.items, values, next, checkStrategy)) } : { strategy: checkStrategy, put };
  const tree = (
    <TreeView
      key={found && query}
      id={handle.current?.id}
      items={found?.items ?? items}
      label={words.options}
      {...given({ checkStrategy: checks.strategy, loadChildren, lines, messages })}
      defaultExpanded={found?.expanded ?? treeSelectExpanded(items, values, defaultExpanded)}
      {...(multiple
        ? { selection: 'none', checkable: true, checked: values, onCheckedChange: checks.put }
        : { value: values, onChange: (next: string[]) => next[0] !== undefined && takes(next[0]) && put(next), onAction: (one: string) => takes(one) && setOpen(false), expandOnPress: leavesOnly === true })}
    />
  );
  return (
    <div className={className ? `${CLASS.root} ${className}` : CLASS.root} ref={root}>
      <div className={CLASS.field} {...inputAttrs({ size })} data-readonly={readOnly ? '' : undefined}>
        <LibInput autoComplete="off" {...(rest as object)} {...reactAttrs(treeSelectAttrs(open, invalid, searchable))} {...(disabled && { disabled: true })} readOnly value={text} placeholder={placeholder ?? words.placeholder} className={CLASS.input} />
        {clearable && values.length > 0 && !disabled && !readOnly && (
          <button type="button" className="fs-btn" {...(INNER_BUTTON as object)} aria-label={words.clear} onClick={() => (put([]), input()?.focus())}>
            <span className="fs-select-chev" ref={mountClear} />
          </button>
        )}
        <span className="fs-select-chev" ref={mountChevron} />
      </div>
      <Popover open={open} onOpenChange={setOpen} anchor={{ getBoundingClientRect: () => (root.current as HTMLElement).getBoundingClientRect() }} width="trigger" align="start" finalFocus={input} aria-label={words.options} className={CLASS.popup}>
        {searchable ? (
          <div className={CLASS.search} ref={mountTreeSearch}>
            <div className={CLASS.box}>
              <div className={CLASS.group} data-size="sm">
                <span className="fs-icon fs-icon-slot" ref={mountSearch} />
                {/* Not the kit's Input, which would take the name and the error of a Field around this. */}
                <input type="search" className={CLASS.input} autoComplete="off" aria-label={words.search} value={query} onChange={(event) => (event.stopPropagation(), setQuery(event.target.value))} />
              </div>
            </div>
            <div role="status" className={CLASS.status} data-empty={found?.count === 0 ? '' : undefined}>{treeSearchStatus(query, found?.count ?? 0, messages)}</div>
            <div hidden={found?.count === 0}>{tree}</div>
          </div>
        ) : (
          tree
        )}
      </Popover>
    </div>
  );
});
