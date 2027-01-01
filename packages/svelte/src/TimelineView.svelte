<!--
  Svelte wrapper over the framework-free Timeline view. Changes of `preset`, `date`, `selection`, `calendar` and `filter` go through the view's setters,
  so its scroll and focus survive them; a change of a prop with neither a setter, the view's `update` nor a stable
  function of its own recreates the view. The `item` snippet renders each item's content and the `tooltip` snippet draws
  the description box, both mounted with the contexts of this component.
-->
<script lang="ts" generics="R, L = unknown, P = unknown">
  import { createTimelineView, type TimelineView as TimelineEngine } from '@flowact/timeline-view';
  import { timelineViewFirstView } from '@flowact/first-view';
  import { getAllContexts, untrack } from 'svelte';
  import FirstView from './FirstView.svelte';
  import { watch } from './Grid.svelte';
  import { useInLanguage } from './language.ts';
  import { defined, given, keep, live as liveOf, picked } from './options.ts';
  import { CREATE, LIVE, OPTIONS, snippetContent, snippetTooltip, UPDATE, type TimelineViewProps } from './timeline-view.ts';

  const props: TimelineViewProps<R, L, P> = $props();
  const filled = useInLanguage('timelineView', () => props);
  const context = getAllContexts();
  let current: TimelineEngine<R> | null = null;
  // A prop built again with the content it had is no change, and a `live` prop recreates only when it is set, unset or given another value: a derived list whose values stay the same does not rerun the attachment.
  let kept: readonly unknown[] = [];
  const remake = $derived.by(() => (kept = keep(kept, [...CREATE.map((k) => filled[k]), ...given(props, LIVE)])));

  export function engine(): TimelineEngine<R> | null {
    return current;
  }

  /** The attachment reads the props without a setter, so a change to one reruns it and recreates the view. */
  function attach(host: HTMLElement): () => void {
    // Set through CSSOM: a style attribute in the markup is an inline style that a strict CSP blocks.
    host.style.height = '100%';
    void remake;
    const view = untrack(() => {
      return createTimelineView<R, L, P>(host, {
        ...defined(filled, OPTIONS),
        ...liveOf(() => props, LIVE),
        ...(props.item && { itemContent: snippetContent(props.item, context) }),
        ...(props.tooltip && { tooltip: snippetTooltip(props.tooltip, context) }),
        onPresetChange: (p) => props.onPresetChange?.(p),
        onDateChange: (d) => props.onDateChange?.(d),
        onSelectionChange: (c) => props.onSelectionChange?.(c),
        onOpen: (o) => props.onOpen?.(o),
        ...(props.onMenu && { onMenu: (m) => props.onMenu?.(m) }),
      });
    });
    current = view;
    // One draw for a change of an option or a new inline function; none for any other render.
    watch(() => [...UPDATE.map((k) => props[k]), ...LIVE.map((k) => props[k])], () => view.update(picked(props, UPDATE)));
    /** What the view shows now, so a change applies only the props that changed. */
    let applied = untrack(() => ({ preset: props.preset, date: props.date }));
    // One effect reads both props so a preset and a date set together apply in that order: setPreset moves the date
    // to the middle of the viewport, and the date the caller set with the preset must win.
    // A prop that follows the user's navigation through onPresetChange or onDateChange is already shown.
    watch(
      () => ({ preset: props.preset, date: props.date }),
      (next) => {
        if (next.preset !== applied.preset && next.preset !== undefined && next.preset !== view.getPreset()) view.setPreset(next.preset);
        if (next.date !== applied.date && next.date !== undefined && next.date !== view.getDate()) view.setDate(next.date);
        applied = next;
      },
    );
    // A render that builds the same calendar again passes a new object; the view reads what it holds.
    watch(
      () => props.calendar,
      (calendar) => view.setCalendars({ ...(calendar && { calendar }) }),
    );
    watch(
      () => props.filter,
      (filter) => view.setFilter(filter),
    );
    watch(
      () => props.selection,
      (ids) => ids && view.setSelection(ids),
    );
    return () => {
      view.destroy();
      current = null;
    };
  }
</script>

<div {@attach attach}><FirstView first={props.firstView} html={() => timelineViewFirstView(defined(filled, OPTIONS), props.firstView)} /></div>
