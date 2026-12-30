<!-- The data of graph-setup.ts through the Svelte wrapper, with nodes from a snippet whose component reads a value set above the view. -->
<script lang="ts">
  import type { Graph as GraphEngine } from '@flowact/graph';
  import { Graph, type GraphExports, type GraphNodeArgs } from '@flowact/svelte';
  import { setContext } from 'svelte';
  import GraphNode from './graph-node.svelte';
  import { options } from './graph-setup.ts';

  setContext('parent-value', 'parent');
  let props = $state.raw<Partial<typeof options>>({});
  // Its own prop: a spread of a fresh object makes every prop of the component read that object, so a new one would
  // recreate the view whatever the wrapper does, and the `selection` setter would never be the thing that applies it.
  let selection = $state.raw(options.selection);
  let view: GraphExports | undefined;

  export const change = ({ selection: picked, ...rest }: Partial<typeof options>): void => {
    if (picked) selection = picked;
    if (Object.keys(rest).length > 0) props = { ...props, ...rest };
  };
  export const engine = (): GraphEngine<unknown> | null | undefined => view?.engine();
</script>

{#snippet node({ record }: GraphNodeArgs)}<GraphNode node={record} />{/snippet}
<Graph bind:this={view} {...options} {...props} {selection} {node} />
