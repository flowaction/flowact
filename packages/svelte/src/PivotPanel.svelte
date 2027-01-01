<!--
  Svelte wrapper over the framework-free pivot settings panel. `columns`, `pivot`, and `columnState` go through its
  setters, so the panel and its focus survive them; pass the grid the same `pivot` and `columnState`.
-->
<script lang="ts" generics="R">
  import { createPivotPanel, type PivotPanel as PanelEngine } from '@flowact/grid';
  import { untrack } from 'svelte';
  import { watch } from './Grid.svelte';
  import { PANEL_CREATE, PANEL_OPTIONS, type PivotPanelProps } from './grid.ts';
  import { useInLanguage } from './language.ts';
  import { defined, keep } from './options.ts';

  const props: PivotPanelProps<R> = $props();
  const filled = useInLanguage('pivotPanel', () => props);
  let current: PanelEngine<R> | null = null;

  // A prop built again with the content it had is no change: a derived list whose values stay the same does not rerun the attachment.
  let kept: readonly unknown[] = [];
  const remake = $derived.by(() => (kept = keep(kept, PANEL_CREATE.map((k) => filled[k]))));

  export function engine(): PanelEngine<R> | null {
    return current;
  }

  /** The attachment reads the options without a setter, so a change to one reruns it and recreates the panel. */
  function attach(host: HTMLElement): () => void {
    void remake;
    const panel = untrack(() =>
      createPivotPanel(host, {
        ...defined(filled, PANEL_OPTIONS),
        onPivotChange: (p) => props.onPivotChange?.(p),
        onColumnStateChange: (s) => props.onColumnStateChange?.(s),
      }),
    );
    current = panel;
    watch(() => props.columns, (c) => panel.setColumns(c));
    watch(() => props.pivot, (p) => panel.setPivot(p));
    watch(() => props.columnState, (s) => s && panel.setColumnState(s));
    return () => {
      panel.destroy();
      current = null;
    };
  }
</script>

<div {@attach attach}></div>
