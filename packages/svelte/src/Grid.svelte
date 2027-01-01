<!--
  Svelte wrapper over the framework-free grid. Prop changes go through the grid's setters, so the grid,
  its scroll position, and its focus survive them. Snippets in `cells` render that column's cells, the `rowDetail` snippet draws the detail area of a record, and
  components in `editors` render cell editors, both mounted with the contexts of this component.
-->
<script module lang="ts">
  import { untrack } from 'svelte';

  /** Runs `apply` with what `read` returns each time it changes, not on the first run. The Gantt, Scheduler, and Kanban components import it too. */
  export function watch<T>(read: () => T, apply: (value: T) => void): void {
    let first = true;
    $effect(() => {
      const value = read();
      if (first) first = false;
      else untrack(() => apply(value));
    });
  }
</script>

<script lang="ts" generics="R">
  import { createGrid, type Grid as GridEngine } from '@flowact/grid';
  import { gridFirstView } from '@flowact/first-view';
  import { getAllContexts } from 'svelte';
  import FirstView from './FirstView.svelte';
  import { CREATE, cellColumns, OPTIONS, snippetDetail, svelteEditor, type GridProps } from './grid.ts';
  import { useInLanguage } from './language.ts';
  import { defined, keep } from './options.ts';

  const props: GridProps<R> = $props();
  const filled = useInLanguage('grid', () => props);
  const context = getAllContexts();
  let current: GridEngine<R> | null = null;

  // A prop built again with the content it had is no change: a derived list whose values stay the same does not rerun the attachment.
  let kept: readonly unknown[] = [];
  const remake = $derived.by(() => (kept = keep(kept, CREATE.map((k) => filled[k]))));

  export function engine(): GridEngine<R> | null {
    return current;
  }

  /** The attachment reads the options without a setter, so a change to one reruns it and recreates the grid. */
  function attach(host: HTMLElement): () => void {
    // Set through CSSOM: a style attribute in the markup is an inline style that a strict CSP blocks.
    host.style.height = '100%';
    void remake;
    const grid = untrack(() => {
      const editors = props.editors ?? {};
      return createGrid<R>(host, {
        ...defined(filled, OPTIONS),
        // The grid always gets a handler, so without one of the app's it is told that no rows are to be selected.
        ...(!props.onSelectionChange && !props.selection && { rowSelection: props.rowSelection ?? false }),
        columns: cellColumns(props.columns, props.cells, context),
        ...(props.rowDetail && { rowDetail: snippetDetail(props.rowDetail, context) }),
        editors: Object.fromEntries(Object.keys(editors).map((name) => [name, svelteEditor(() => props.editors?.[name], context)])),
        onFocusChange: (f) => props.onFocusChange?.(f),
        onColumnStateChange: (s) => props.onColumnStateChange?.(s),
        onSelectionChange: (s) => props.onSelectionChange?.(s),
        onOpen: (o) => props.onOpen?.(o),
        ...(props.onMenu && { onMenu: (m) => props.onMenu?.(m) }),
        onPaste: (r) => props.onPaste?.(r),
        onSelectionSummaryChange: (v) => props.onSelectionSummaryChange?.(v),
        onPageChange: (v) => props.onPageChange?.(v),
        onOpenDetailsChange: (v) => props.onOpenDetailsChange?.(v),
        onRowsChange: (r) => props.onRowsChange?.(r),
        onQueryChange: (q) => props.onQueryChange?.(q),
      });
    });
    current = grid;
    watch(() => [props.columns, props.cells], () => grid.setColumns(cellColumns(props.columns, props.cells, context)));
    watch(() => props.rowClass, (c) => grid.setRowClass(c));
    watch(() => props.rowHeights, (h) => grid.setRowHeights(h));
    watch(() => props.search, (s) => grid.setSearch(s ?? null));
    watch(() => props.query, (q) => grid.setQuery(q ?? {}));
    watch(() => props.columnState, (s) => s && grid.setColumnState(s));
    watch(() => props.selection, (s) => s && grid.setSelection(s));
    watch(() => props.page, (v) => grid.setPage(v ?? null));
    watch(() => props.openDetails, (v) => grid.setOpenDetails(v ?? []));
    watch(() => props.pinnedRows, (v) => grid.setPinnedRows(v ?? {}));
    return () => {
      grid.destroy();
      current = null;
    };
  }
</script>

<div {@attach attach}><FirstView first={props.firstView} html={() => gridFirstView({ ...defined(filled, OPTIONS), columns: props.columns, rowDetail: props.rowDetail }, props.firstView)} /></div>
