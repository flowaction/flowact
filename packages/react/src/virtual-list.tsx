'use client';

/**
 * React wrapper over the framework-free virtual list. Rows render through portals into the list's
 * row elements, so they stay in the caller's React tree and see its context. Row updates from a
 * scroll are flushed in a microtask, before the browser paints, so no blank frame shows.
 */
import { createVirtualList, type VirtualList as Engine } from '@flowact/dom';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { usePortals } from './portals.ts';
import { useLayoutEffect } from './ref.ts';

export interface VirtualListProps<T> {
  readonly count: number;
  readonly rowHeight: number;
  readonly item: (index: number) => T;
  readonly renderRow: (item: T, index: number) => ReactNode;
  readonly className?: string;
  readonly style?: CSSProperties;
}

export function VirtualList<T>(props: VirtualListProps<T>): ReactNode {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const portals = usePortals();

  useLayoutEffect(() => {
    const list = createVirtualList<T>(host.current as HTMLDivElement, {
      count: latest.current.count,
      rowHeight: latest.current.rowHeight,
      item: (i) => latest.current.item(i),
      row: (el) => ({
        update: (item, index) => portals.set(el, () => latest.current.renderRow(item, index)),
        destroy: () => portals.delete(el),
      }),
    });
    engine.current = list;
    return () => {
      engine.current = null;
      list.destroy();
      portals.clear();
    };
    // The engine is created once; count and item changes go through setCount and refresh below.
  }, []);

  useEffect(() => {
    engine.current?.setCount(props.count);
  }, [props.count]);
  useEffect(() => {
    engine.current?.refresh();
  }, [props.item, props.renderRow]);

  return (
    <div ref={host} className={props.className} style={{ height: '100%', ...props.style }}>
      {portals.nodes()}
    </div>
  );
}
