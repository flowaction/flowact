/** The Svelte graph view's props, exports, the props whose change recreates it, and its snippet nodes. */
import type { Graph as GraphEngine, GraphOptions } from '@flowact/graph';
import { flushSync, type Snippet } from 'svelte';
import { mountSnippet, type AnyRecord, type Props } from './grid.ts';
import { GRAPH, keysOf } from './options.ts';

/** What the `node` snippet gets. */
export interface GraphNodeArgs<R = AnyRecord> {
  readonly record: R;
  /** The node's position in the store's order. */
  readonly index: number;
}

/** The core options, with a snippet in place of the `node` factory. */
export interface GraphProps<R = AnyRecord> extends Props<Omit<GraphOptions<R>, 'node'>> {
  /** Renders each drawn node. Read when a node element is first filled. */
  readonly node: Snippet<[GraphNodeArgs<R>]>;
}

export interface GraphExports<R = AnyRecord> {
  /** The view instance, from the first effect run until destroy. */
  engine(): GraphEngine<R> | null;
}

export const CREATE = keysOf(GRAPH, 'recreate');
export const OPTIONS = keysOf(GRAPH, 'recreate', 'setter');

/** Node elements that mount the `node` snippet `read` returns under `context` on their first record. */
export function snippetNodes(read: () => Snippet<[GraphNodeArgs]>, context: Map<unknown, unknown>): GraphOptions<AnyRecord>['node'] {
  return (el) => {
    let node: ReturnType<typeof mountSnippet<GraphNodeArgs>> | undefined;
    return {
      update(record, index) {
        if (node) node.set({ record, index });
        else node = mountSnippet(el, read(), { record, index }, context);
      },
      flush: flushSync,
      destroy: () => node?.unmount(),
    };
  };
}
