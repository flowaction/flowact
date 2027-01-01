'use client';

import type { VirtualScrollerProps } from '@flowact/ui';
import { firstRows, mountVirtual, rowAttrs, rowKey, VIRTUAL_CLASS, VIRTUAL_PROPS, virtualAttrs, type VirtualHandle } from '@flowact/ui/internal';
import { takesRef } from './compat.ts';
import { reactAttrs } from './part.tsx';
import { type ComponentPropsWithRef, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';

const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;

/** Thousands of rows of any height, with only those in view in the page. `children` draws one row. */
export const VirtualScroller = /* @__PURE__ */ takesRef(function VirtualScroller<T>({
  className,
  ref,
  children,
  ...props
}: VirtualScrollerProps<T> & { children: (item: T, index: number) => ReactNode } & Omit<ComponentPropsWithRef<'div'>, (typeof VIRTUAL_PROPS)[number] | 'children'> & { [data: `data-${string}`]: unknown }) {
  const root = useRef<HTMLDivElement | null>(null);
  const handle = useRef<VirtualHandle<T> | null>(null);
  const own = Object.fromEntries(VIRTUAL_PROPS.flatMap((name) => (props[name] === undefined ? [] : [[name, props[name]]]))) as unknown as VirtualScrollerProps<T>;
  const rest = Object.fromEntries(Object.entries(props).filter(([name]) => !(VIRTUAL_PROPS as readonly string[]).includes(name)));
  const [rows, draw] = useState(() => firstRows(own.items.length));
  const latest = useRef(own);
  latest.current = own;
  useBeforePaint(() => {
    const made = (handle.current = mountVirtual(root.current as HTMLElement, latest.current, draw));
    return () => {
      handle.current = null;
      made.destroy();
    };
  }, []);
  useBeforePaint(() => handle.current?.update(latest.current));
  return (
    <div
      {...reactAttrs(virtualAttrs(own.label))}
      {...rest}
      className={className ? `${VIRTUAL_CLASS.root} ${className}` : VIRTUAL_CLASS.root}
      ref={(el) => {
        root.current = el;
        if (typeof ref === 'function') return ref(el);
        if (ref) ref.current = el;
        return undefined;
      }}
    >
      <div className={VIRTUAL_CLASS.canvas} role="presentation">
        {rows
          .filter((index) => index < own.items.length)
          .map((index) => (
            <div key={rowKey(own, index)} {...rowAttrs(index, own.items.length)} className={VIRTUAL_CLASS.row}>
              {children(own.items[index] as T, index)}
            </div>
          ))}
      </div>
    </div>
  );
});
