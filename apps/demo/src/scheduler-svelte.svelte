<!--
  The scheduler page's scenario through the Svelte wrapper, with `view` and `date` as props that follow the user's
  navigation. `?content=app` renders event content from the `event` snippet as components that read a value set above,
  and `?editor=custom` replaces the event editor with a Svelte one-textarea editor of the title that reads the same value.
  `?editor=custom&factory` passes the vanilla page's core factory as `editorFactory` instead. `?tooltip` draws the
  description box from the `tooltip` snippet.
-->
<script lang="ts">
  import type { Id } from '@flowact/data';
  import type { WallTime } from '@flowact/recurrence';
  import type { CollapsedRows, EventContentContext, Scheduler as SchedulerEngine, SchedulerResourceContext, SchedulerTooltipContext, SchedulerView } from '@flowact/scheduler';
  import { Scheduler, type SchedulerExports } from '@flowact/svelte';
  import { setContext } from 'svelte';
  import EventContent from './event-content.svelte';
  import TitleEditor from './scheduler-title-editor.svelte';
  import { LUNCH } from './scheduler-scenario.ts';
  import { APP_VALUE, appContent, customEditor, domEditor, factoryEditor, inlineHours, inlinePage, inlineViews, lunchAgain, options, otherOptions, regrouped, resourceText, richHeader, shoutedResources, titleHas, tooltipText, unhidden, type Row } from './scheduler-setup.ts';

  setContext('app-value', APP_VALUE);
  // `?tooltip` is read once: the snippet goes in only when the page asked for a description box.
  const { tooltip: coreTooltip, filter: _first, ...rest } = options;
  let view = $state<SchedulerView>(options.view);
  let date = $state<WallTime>(options.date);
  let resources = $state.raw(options.resources);
  let timeEditorMessages = $state.raw(options.timeEditorMessages);
  let messages = $state.raw(options.messages);
  let groups = $state.raw(options.groups);
  let calendar = $state.raw(options.calendar);
  let toolbar = $state.raw(options.toolbar);
  let selection = $state.raw(options.selection);
  let collapsed = $state.raw(options.collapsed);
  let filter = $state.raw(options.filter);
  let tick = $state(0);
  // `?inline`: the same views and hours in a new array and a new object on every render, read with `tick` so `bump` passes them. Each is its own prop: a spread of a fresh object makes every prop read that object.
  const inlineViewsProp = $derived(inlinePage ? (void tick, inlineViews()) : options.views);
  const inlineHoursProp = $derived(inlinePage ? (void tick, inlineHours()) : options.hours);
  let scheduler: SchedulerExports | undefined;

  export const show = (v: SchedulerView, d: WallTime): void => {
    view = v;
    date = d;
  };
  export const setCalendar = (same?: boolean): void => void (calendar = same ? lunchAgain() : LUNCH);
  export const setSelection = (ids: readonly Id[]): void => void (selection = ids);
  export const setCollapsed = (rows: CollapsedRows): void => void (collapsed = rows);
  export const setFilter = (text?: string): void => void (filter = titleHas(text));
  export const shout = (): void => void (resources = shoutedResources);
  export const setTimeEditorMessages = (m: typeof timeEditorMessages): void => void (timeEditorMessages = m);
  export const setMessages = (m: typeof messages): void => void (messages = m);
  export const regroup = (unhide?: boolean): void => void (groups = unhide ? unhidden : regrouped);
  export const setToolbar = (on: boolean): void => void (toolbar = on);
  export const bump = (): void => void (tick += 1);
  export const engine = (): SchedulerEngine | null | undefined => scheduler?.engine();
</script>

{#snippet event({ record }: EventContentContext<Row>)}
  <EventContent {record} />
{/snippet}

<!-- `?header=1` draws each resource's header. -->
{#snippet resource(ctx: SchedulerResourceContext<unknown>)}
  <span data-parent={APP_VALUE}>{resourceText(ctx.resource)}</span>
{/snippet}

<!-- `?tooltip` draws the description box through the wrapper's own snippet, not the core option, so mountSnippet is what runs. -->
{#snippet tooltip(ctx: SchedulerTooltipContext<Row>)}
  <span data-parent={APP_VALUE}>{tooltipText(ctx)}</span>
{/snippet}

<Scheduler
  bind:this={scheduler}
  {...rest}
  {view}
  {date}
  {resources}
  {timeEditorMessages}
  {messages}
  {groups}
  {calendar}
  {toolbar}
  {selection}
  {collapsed}
  {filter}
  views={inlineViewsProp}
  hours={inlineHoursProp}
  editor={customEditor && !factoryEditor ? TitleEditor : undefined}
  editorFactory={factoryEditor ? domEditor : undefined}
  event={appContent ? event : undefined}
  resource={richHeader ? resource : undefined}
  tooltip={coreTooltip ? tooltip : undefined}
  onViewChange={(v) => {
    options.onViewChange?.(v);
    view = v;
  }}
  onDateChange={(d) => {
    options.onDateChange?.(d);
    date = d;
  }}
/>
{#if otherOptions}
  <Scheduler {...otherOptions} />
{/if}
