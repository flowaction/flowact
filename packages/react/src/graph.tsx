'use client';

/**
 * React wrapper over the framework-free graph view. Nodes render through portals into the view's node elements,
 * inside the caller's React tree; a node leaving the drawn area unmounts its portal. A change of `selection`,
 * `collapsed`, `filter` or `view` goes through the view's setter; a change of any other option recreates the view.
 */
import { createGraph, type Graph as GraphEngine, type GraphOptions } from '@flowact/graph';
import { useImperativeHandle, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { useInLanguage } from './language.tsx';
import { GRAPH, keysOf, same } from './options.ts';
import { useRecreate } from './recreate.ts';
import { usePortals } from './portals.ts';
import { takesRef, useLayoutEffect } from './ref.ts';

export interface GraphProps<R> extends Omit<GraphOptions<R>, 'node'> {
  readonly renderNode: (record: R, index: number) => ReactNode;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<GraphEngine<R>>;
}

const CREATE = keysOf(GRAPH, 'recreate');

export const Graph = /* @__PURE__ */ takesRef(function Graph<R>(asked: GraphProps<R>): ReactNode {
  const props = useInLanguage('graph', asked);
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<GraphEngine<R> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const portals = usePortals();
  /** What the view shows now, so a render applies only what changed. */
  const applied = useRef({ selection: props.selection, collapsed: props.collapsed, view: props.view });
  const recreate = useRecreate(CREATE.map((k) => props[k]));

  useLayoutEffect(() => {
    const { renderNode: _n, className: _c, style: _s, ref: _r, ...options } = latest.current;
    const graph = createGraph<R>(host.current as HTMLDivElement, {
      ...options,
      onSelectionChange: (c) => latest.current.onSelectionChange?.(c),
      onCollapsedChange: (c) => latest.current.onCollapsedChange?.(c),
      onViewChange: (v) => latest.current.onViewChange?.(v),
      onOpen: (o) => latest.current.onOpen?.(o),
      ...(latest.current.onMenu && { onMenu: (m) => latest.current.onMenu?.(m) }),
      node: (el) => ({
        update: (record, index) => portals.set(el, () => latest.current.renderNode(record, index)),
        flush: portals.flush,
        destroy: () => portals.delete(el),
      }),
    });
    applied.current = { selection: options.selection, collapsed: options.collapsed, view: options.view };
    engine.current = graph;
    return () => {
      engine.current = null;
      graph.destroy();
      portals.clear();
    };
  }, recreate);

  useLayoutEffect(() => {
    const graph = engine.current;
    const a = applied.current;
    if (!graph) return;
    graph.setFilter(props.filter);
    if (props.selection !== a.selection && props.selection) graph.setSelection(props.selection);
    if (props.collapsed !== a.collapsed && props.collapsed) graph.setCollapsed(props.collapsed);
    // By content: a view written inline is a new object on every render, and would undo what the user scrolled since.
    if (props.view && !same(props.view, a.view)) graph.setView(props.view);
    applied.current = { selection: props.selection, collapsed: props.collapsed, view: props.view };
  });

  useImperativeHandle(props.ref, () => engine.current as GraphEngine<R>, recreate);

  return (
    <div ref={host} className={props.className} style={{ height: '100%', ...props.style }}>
      {portals.nodes()}
    </div>
  );
});
