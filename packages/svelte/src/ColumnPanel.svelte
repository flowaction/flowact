<!--
  Svelte wrapper over the framework-free column panel. `columns` and `columnState` go through its setters, so the panel
  and its focus survive them; give the grid the same `columnState`, and take back what `onColumnStateChange` of both gives.
-->
<script lang="ts" generics="R">
  import { createColumnPanel, type ColumnPanel as PanelEngine } from '@flowact/grid';
  import { untrack } from 'svelte';
  import { watch } from './Grid.svelte';
  import { COLUMN_CREATE, COLUMN_OPTIONS, type ColumnPanelProps } from './grid.ts';
  import { useInLanguage } from './language.ts';
  import { defined, keep } from './options.ts';

  const props: ColumnPanelProps<R> = $props();
  const filled = useInLanguage('columnPanel', () => props);
  let current: PanelEngine<R> | null = null;

  // A prop built again with the content it had is no change: a derived list whose values stay the same does not rerun the attachment.
  let kept: readonly unknown[] = [];
  const remake = $derived.by(() => (kept = keep(kept, COLUMN_CREATE.map((k) => filled[k]))));

  export function engine(): PanelEngine<R> | null {
    return current;
  }

  /** The attachment reads the options without a setter, so a change to one reruns it and recreates the panel. */
  function attach(host: HTMLElement): () => void {
    void remake;
    const panel = untrack(() =>
      createColumnPanel(host, {
        ...defined(filled, COLUMN_OPTIONS),
        onColumnStateChange: (s) => props.onColumnStateChange?.(s),
      }),
    );
    current = panel;
    watch(() => props.columns, (c) => panel.setColumns(c));
    watch(() => props.columnState, (s) => s && panel.setColumnState(s));
    return () => {
      panel.destroy();
      current = null;
    };
  }
</script>

<div {@attach attach}></div>
