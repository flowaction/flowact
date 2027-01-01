<!--
  Svelte wrapper over the framework-free filter tree panel. `columns` and `where` go through its setters, so the
  panel and its focus survive them; put what `onWhereChange` gives into the grid's column state as `where`, and pass
  back the `where` the grid reports, which drops a tree it cannot apply.
-->
<script lang="ts" generics="R">
  import { createFilterPanel, type FilterPanel as PanelEngine } from '@flowact/grid';
  import { untrack } from 'svelte';
  import { watch } from './Grid.svelte';
  import { FILTER_CREATE, FILTER_OPTIONS, type FilterPanelProps } from './grid.ts';
  import { useInLanguage } from './language.ts';
  import { defined, keep } from './options.ts';

  const props: FilterPanelProps<R> = $props();
  const filled = useInLanguage('filterPanel', () => props);
  let current: PanelEngine<R> | null = null;

  // A prop built again with the content it had is no change: a derived list whose values stay the same does not rerun the attachment.
  let kept: readonly unknown[] = [];
  const remake = $derived.by(() => (kept = keep(kept, FILTER_CREATE.map((k) => filled[k]))));

  export function engine(): PanelEngine<R> | null {
    return current;
  }

  /** The attachment reads the options without a setter, so a change to one reruns it and recreates the panel. */
  function attach(host: HTMLElement): () => void {
    void remake;
    const panel = untrack(() =>
      createFilterPanel(host, {
        ...defined(filled, FILTER_OPTIONS),
        onWhereChange: (w) => props.onWhereChange?.(w),
      }),
    );
    current = panel;
    watch(() => props.columns, (c) => panel.setColumns(c));
    watch(() => props.where, (w) => panel.setWhere(w));
    return () => {
      panel.destroy();
      current = null;
    };
  }
</script>

<div {@attach attach}></div>
