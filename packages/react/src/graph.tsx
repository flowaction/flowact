'use client';

/**
 * React wrapper over the framework-free graph view. Nodes render through portals into the view's node elements,
 * inside the caller's React tree; a node leaving the drawn area unmounts its portal. A change of `selection` goes
 * through the view's setter; a change of any other option recreates the view.
 */
import { createGraph, type Graph as GraphEngine, type GraphOptions } from '@flowact/graph';
import { useImperativeHandle, useLayoutEffect, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { GRAPH, keysOf } from './options.ts';
import { useRecreate } from './recreate.ts';
import { usePortals } from './portals.ts';

export interface GraphProps<R> extends Omit<GraphOptions<R>, 'node'> {
  readonly renderNode: (record: R, index: number) => ReactNode;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<GraphEngine<R>>;
}

const CREATE = keysOf(GRAPH, 'recreate');

export function Graph<R>(props: GraphProps<R>): ReactNode {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<GraphEngine<R> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const portals = usePortals();
  /** What the view shows now, so a render applies only a selection that changed. */
  const applied = useRef(props.selection);
  const recreate = useRecreate(CREATE.map((k) => props[k]));

  useLayoutEffect(() => {
    const { renderNode: _n, className: _c, style: _s, ref: _r, ...options } = latest.current;
    const graph = createGraph<R>(host.current as HTMLDivElement, {
      ...options,
      onSelectionChange: (c) => latest.current.onSelectionChange?.(c),
      onOpen: (o) => latest.current.onOpen?.(o),
      ...(latest.current.onMenu && { onMenu: (m) => latest.current.onMenu?.(m) }),
      node: (el) => ({
        update: (record, index) => portals.set(el, () => latest.current.renderNode(record, index)),
        destroy: () => portals.delete(el),
      }),
    });
    applied.current = options.selection;
    engine.current = graph;
    return () => {
      engine.current = null;
      graph.destroy();
      portals.clear();
    };
  }, recreate);

  useLayoutEffect(() => {
    const graph = engine.current;
    if (graph && props.selection !== applied.current && props.selection) graph.setSelection(props.selection);
    applied.current = props.selection;
  });

  useImperativeHandle(props.ref, () => engine.current as GraphEngine<R>, recreate);

  return (
    <div ref={host} className={props.className} style={{ height: '100%', ...props.style }}>
      {portals.nodes()}
    </div>
  );
}
