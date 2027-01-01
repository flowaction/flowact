<!--
  Svelte wrapper over the framework-free graph view. The `node` snippet renders each drawn node, mounted with the
  contexts of this component; a node leaving the drawn area unmounts it. A change of `selection`, `collapsed`, `filter` or
  `view` goes through the view's setter; a change of any other prop recreates the view.
-->
<script lang="ts" generics="R">
  import { createGraph, type Graph as GraphEngine } from '@flowact/graph';
  import { getAllContexts, untrack } from 'svelte';
  import { CREATE, OPTIONS, snippetNodes, type GraphProps } from './graph.ts';
  import { watch } from './Grid.svelte';
  import { useInLanguage } from './language.ts';
  import { defined, keep, same } from './options.ts';

  const props: GraphProps<R> = $props();
  const filled = useInLanguage('graph', () => props);
  const context = getAllContexts();
  let current: GraphEngine<R> | null = null;

  // A prop built again with the content it had is no change: a derived list whose values stay the same does not rerun the attachment.
  let kept: readonly unknown[] = [];
  const remake = $derived.by(() => (kept = keep(kept, CREATE.map((k) => filled[k]))));

  export function engine(): GraphEngine<R> | null {
    return current;
  }

  /** The attachment reads the props without a setter, so a change to one reruns it and recreates the view. */
  function attach(host: HTMLElement): () => void {
    // Set through CSSOM: a style attribute in the markup is an inline style that a strict CSP blocks.
    host.style.height = '100%';
    void remake;
    const graph = untrack(() =>
      createGraph<R>(host, {
        ...defined(filled, OPTIONS),
        onSelectionChange: (c) => props.onSelectionChange?.(c),
        onCollapsedChange: (c) => props.onCollapsedChange?.(c),
        onViewChange: (v) => props.onViewChange?.(v),
        onOpen: (o) => props.onOpen?.(o),
        ...(props.onMenu && { onMenu: (m) => props.onMenu?.(m) }),
        node: snippetNodes(() => props.node, context),
      }),
    );
    current = graph;
    watch(() => props.selection, (s) => s && graph.setSelection(s));
    watch(() => props.collapsed, (c) => c && graph.setCollapsed(c));
    watch(() => props.filter, (f) => graph.setFilter(f));
    // By content: a view written inline is a new object on every render.
    let was = untrack(() => props.view);
    watch(() => props.view, (v) => {
      if (v && !same(v, was)) graph.setView(v);
      was = v;
    });
    return () => {
      graph.destroy();
      current = null;
    };
  }
</script>

<div {@attach attach}></div>
