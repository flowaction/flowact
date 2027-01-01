'use client';

import { useMessages } from '@flowact/react/language';
import type { SortableItem, SortableListProps } from '@flowact/ui';
import { mountGrip, mountSortable, SORTABLE_LIST_CLASS as CLASS, sortableHandleAttrs, type SortableHandle, type SortableListState } from '@flowact/ui/internal';
import { type ComponentPropsWithRef, type ReactNode, useEffect, useRef } from 'react';

type Native = Omit<ComponentPropsWithRef<'div'>, keyof SortableListProps | 'children' | 'onChange' | 'ref'>;

/** `children` draws a row from its item. Without it the label shows. */
export function SortableList<T extends SortableItem>({ items, label, disabled, messages: said, onChange, children, className, ...rest }: SortableListProps<T> & { onChange: (items: T[]) => void; children?: (item: T, index: number) => ReactNode } & Native) {
  const messages = useMessages('sortableList', said);
  const root = useRef<HTMLDivElement>(null);
  const handle = useRef<SortableHandle>(undefined);
  const state = { items, disabled, messages, onChange } as unknown as SortableListState;
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    handle.current = mountSortable(root.current as HTMLElement, latest.current);
    return () => handle.current?.destroy();
  }, []);
  useEffect(() => handle.current?.update(latest.current));
  return (
    <div {...rest} className={className ? `${CLASS.root} ${className}` : CLASS.root} ref={root}>
      <ul className={CLASS.list} role="list" aria-label={label}>
        {items.map((item, index) => (
          <li key={item.value} className={CLASS.row}>
            <button type="button" className={CLASS.handle} {...sortableHandleAttrs(item, messages)} disabled={disabled === true || item.disabled === true}>
              <span className="fs-icon-slot" ref={mountGrip} />
            </button>
            <div className={CLASS.body}>{children ? children(item, index) : item.label}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
