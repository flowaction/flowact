<!--
  Svelte wrapper over the framework-free Gantt. Changes of `zoom`, `columnState`, `selection`, `markers`, `layers`,
  `alternative`, `baselines`, `calendar` and `calendars` go through the Gantt's setters, so its scroll, collapse state, and focus survive them; a change of a prop without a setter,
  `columns` and `cells` included, recreates the Gantt. Snippets in `cells` render that column's cells of
  the task grid, as in `Grid`, the `bar` snippet draws every bar's content, and the `tooltip` snippet draws the description box, all mounted with the contexts of this component.
-->
<script lang="ts" generics="R, U = unknown">
  import { createGantt, type Gantt as GanttEngine } from '@flowact/gantt';
  import { ganttFirstView } from '@flowact/first-view';
  import { getAllContexts, untrack } from 'svelte';
  import { CREATE, LIVE, OPTIONS, snippetBar, snippetTooltip, UPDATE, type GanttProps } from './gantt.ts';
  import FirstView from './FirstView.svelte';
  import { watch } from './Grid.svelte';
  import { cellColumns } from './grid.ts';
  import { useInLanguage } from './language.ts';
  import { defined, given, keep, live as liveOf, picked } from './options.ts';

  const props: GanttProps<R, U> = $props();
  const filled = useInLanguage('gantt', () => props);
  const context = getAllContexts();
  let current: GanttEngine<R> | null = null;
  // A prop built again with the content it had is no change, and a `live` prop recreates only when it is set, unset or given another value: a derived list whose values stay the same does not rerun the attachment.
  let kept: readonly unknown[] = [];
  const remake = $derived.by(() => (kept = keep(kept, [...CREATE.map((k) => filled[k]), ...given(props, LIVE)])));

  export function engine(): GanttEngine<R> | null {
    return current;
  }

  /** The attachment reads the props without a setter, so a change to one reruns it and recreates the Gantt. */
  function attach(host: HTMLElement): () => void {
    // Set through CSSOM: a style attribute in the markup is an inline style that a strict CSP blocks.
    host.style.height = '100%';
    void remake;
    const gantt = untrack(() => {
      return createGantt<R, U>(host, {
        ...defined(filled, OPTIONS),
        ...liveOf(() => props, LIVE),
        ...(props.bar && { barContent: snippetBar(props.bar, context) }),
        ...(props.tooltip && { tooltip: snippetTooltip(props.tooltip, context) }),
        ...(props.editor && { editor: props.editor }),
        columns: cellColumns(props.columns, props.cells, context),
        onColumnStateChange: (s) => props.onColumnStateChange?.(s),
        onZoomChange: (z) => props.onZoomChange?.(z),
        onSelectionChange: (c) => props.onSelectionChange?.(c),
        onCollapsedChange: (c) => props.onCollapsedChange?.(c),
        onLinkSelectionChange: (c) => props.onLinkSelectionChange?.(c),
        onLoadSelectionChange: (c) => props.onLoadSelectionChange?.(c),
        onOpen: (o) => props.onOpen?.(o),
        ...(props.onMenu && { onMenu: (m) => props.onMenu?.(m) }),
      });
    });
    current = gantt;
    // One draw for a change of an option or a new inline function; none for any other render.
    // Only the changed keys: `unloaded` handed over at all, the same function too, counts the schedule again.
    const reads = () => [...UPDATE.map((k) => props[k]), ...LIVE.map((k) => props[k])];
    let shown = untrack(reads);
    watch(reads, (now) => {
      const before = shown;
      shown = now;
      gantt.update(picked(props, UPDATE.filter((_, i) => now[i] !== before[i])));
    });
    watch(() => props.zoom, (z) => z !== undefined && gantt.setZoom(z));
    watch(() => props.columnState, (s) => s && gantt.setColumnState(s));
    watch(() => props.selection, (s) => s && gantt.setSelection(s));
    watch(() => props.collapsed, (c) => c && gantt.setCollapsed(c));
    watch(() => props.markers, (m) => gantt.setMarkers(m ?? []));
    watch(() => props.statusDate, (at) => gantt.setStatusDate(at ?? null));
    watch(() => props.layers, (l) => gantt.setLayers(l ?? []));
    watch(() => props.alternative, (a) => gantt.setAlternative(a ?? null));
    watch(() => props.baselines, (b) => gantt.setBaselines(b));
    // By value in the Gantt, so a new WorkCalendar on every render redraws nothing.
    watch(() => [props.calendar, props.calendars] as const, ([calendar, calendars]) => gantt.setCalendars({ calendar, ...(calendars && { calendars }) }));
    return () => {
      gantt.destroy();
      current = null;
    };
  }
</script>

<div {@attach attach}><FirstView first={props.firstView} html={() => ganttFirstView({ ...defined(filled, OPTIONS), columns: props.columns }, props.firstView)} /></div>
