<!--
  Svelte wrapper over the framework-free scheduler. The `event` snippet renders each event's content, the `resource` snippet
  each resource's header, the `tooltip`
  snippet draws the description box, and an `editor` component renders in the event editor dialog, all mounted with the
  contexts of this component. An `editorFactory` core factory renders there when `editor` is not set.
  Changes of `view`, `date`, `selection`, `collapsed`, `calendar` and `filter` go through the scheduler's setters, so its scroll and focus survive them; a
  change of a prop without a setter recreates the scheduler, except `groups.onHiddenChange`, which is called from the
  latest props.
-->
<script lang="ts" generics="R, U = unknown">
  import { createScheduler, type EventEditorContext, type Scheduler as SchedulerEngine } from '@flowact/scheduler';
  import { schedulerFirstView } from '@flowact/first-view';
  import { getAllContexts, untrack } from 'svelte';
  import FirstView from './FirstView.svelte';
  import { watch } from './Grid.svelte';
  import { dialogEditor } from './grid.ts';
  import { useInLanguage } from './language.ts';
  import { defined, given, keep, live as liveOf } from './options.ts';
  import { CREATE, LIVE, OPTIONS, snippetContent, snippetResource, snippetTooltip, type SchedulerProps } from './scheduler.ts';

  const props: SchedulerProps<R, U> = $props();
  const filled = useInLanguage('scheduler', () => props);
  const context = getAllContexts();
  let current: SchedulerEngine<R> | null = null;
  // A prop built again with the content it had is no change, and a `live` prop recreates only when it is set, unset or given another value: a derived list whose values stay the same does not rerun the attachment.
  // `groups` goes in by the parts that recreate the scheduler: all but `onHiddenChange`.
  let kept: readonly unknown[] = [];
  const remake = $derived.by(() => (kept = keep(kept, [...CREATE.flatMap((k): unknown[] => (k === 'groups' ? [props.groups?.field, props.groups?.list, props.groups?.hidden, props.groups?.color] : [filled[k]])), ...given(props, LIVE)])));

  export function engine(): SchedulerEngine<R> | null {
    return current;
  }

  /** The attachment reads the props without a setter, so a change to one reruns it and recreates the scheduler. */
  function attach(host: HTMLElement): () => void {
    // Set through CSSOM: a style attribute in the markup is an inline style that a strict CSP blocks.
    host.style.height = '100%';
    void remake;
    const scheduler = untrack(() => {
      const { editor, editorFactory, event, resource, tooltip, groups } = props;
      return createScheduler(host, {
        ...defined(filled, OPTIONS),
        ...liveOf(() => props, LIVE),
        ...(editor ? { editor: dialogEditor<EventEditorContext<R>>(editor, context) } : editorFactory && { editor: editorFactory }),
        ...(event && { eventContent: snippetContent(event, context) }),
        ...(resource && { resourceContent: snippetResource(resource, context) }),
        ...(tooltip && { tooltip: snippetTooltip(tooltip, context) }),
        ...(groups && { groups: { ...groups, onHiddenChange: (hidden) => props.groups?.onHiddenChange?.(hidden) } }),
        onViewChange: (v) => props.onViewChange?.(v),
        onDateChange: (d) => props.onDateChange?.(d),
        onSelectionChange: (c) => props.onSelectionChange?.(c),
        onLinkSelectionChange: (c) => props.onLinkSelectionChange?.(c),
        onCollapsedChange: (c) => props.onCollapsedChange?.(c),
        onOpen: (o) => props.onOpen?.(o),
        ...(props.onMenu && { onMenu: (m) => props.onMenu?.(m) }),
      });
    });
    current = scheduler;
    // One draw for a render that passed a new inline `title`, `create`, `now` or `blocked`; none for any other render.
    watch(() => LIVE.map((k) => props[k]), () => scheduler.update());
    // A prop that follows the user's navigation through onViewChange or onDateChange is already shown.
    watch(() => props.view, (v) => v !== undefined && v !== scheduler.getView() && scheduler.setView(v));
    watch(() => props.date, (d) => d !== undefined && d !== scheduler.getDate() && scheduler.setDate(d));
    watch(() => props.selection, (ids) => ids && scheduler.setSelection(ids));
    watch(() => props.collapsed, (c) => c && scheduler.setCollapsed(c));
    watch(() => props.filter, (f) => scheduler.setFilter(f));
    // A render that builds the same calendar again passes a new object; the scheduler reads what it holds.
    // The resource calendars come with `resources`, which recreates.
    watch(
      () => [props.calendar, props.resources?.calendars] as const,
      ([calendar, calendars]) => scheduler.setCalendars({ ...(calendar && { calendar }), ...(calendars && { calendars }) }),
    );
    return () => {
      scheduler.destroy();
      current = null;
    };
  }
</script>

<div {@attach attach}><FirstView first={props.firstView} html={() => schedulerFirstView(defined(filled, OPTIONS), props.firstView)} /></div>
