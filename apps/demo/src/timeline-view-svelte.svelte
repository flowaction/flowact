<!--
  The vanilla Timeline view page's tasks and options through the Svelte wrapper, with `preset`, `date`, and `calendar` as
  props. `?itemContent` draws each item from the `item` snippet and `?tooltip` the description box from the `tooltip` snippet.
-->
<script lang="ts">
  import { TimelineView, type TimelineViewExports } from '@flowact/svelte';
  import type { WallTime } from '@flowact/recurrence';
  import type { ItemContentContext, TimelinePreset, TimelineView as TimelineEngine, TimelineViewTooltipContext } from '@flowact/timeline-view';
  import type { Id } from '@flowact/data';
  import type { Task } from './timeline-view-scenario.ts';
  import { ALL_DAY, allDayAgain, freshLength, itemText, options, titleHas, tooltipText } from './timeline-view-setup.ts';

  const parentValue = 'parent';
  // `?itemContent` and `?tooltip` are read once: each snippet goes in only when the page asked for that content.
  const { itemContent: coreItem, tooltip: coreTooltip, ...rest } = options;
  let preset = $state(options.preset);
  let date = $state(options.date);
  let calendar = $state.raw(options.calendar);
  let label = $state.raw<string | undefined>(undefined);
  let toolbar = $state.raw(options.toolbar);
  let filter = $state.raw(options.filter);
  let selection = $state.raw(options.selection);
  let tick = $state.raw(0);
  let timeline: TimelineViewExports | undefined;

  export const show = (p: TimelinePreset, d: WallTime): void => {
    preset = p;
    date = d;
  };
  export const allDay = (same?: boolean): void => void (calendar = same ? allDayAgain() : ALL_DAY);
  export const setFilter = (text?: string): void => void (filter = titleHas(text));
  export const setSelection = (ids: readonly Id[]): void => void (selection = ids);
  export const relabel = (): void => void (label = 'Renamed');
  export const setToolbar = (on: boolean): void => void (toolbar = on);
  export const renew = (): void => void (tick += 1);
  export const engine = (): TimelineEngine | null | undefined => timeline?.engine();
</script>

<!-- `?itemContent` and `?tooltip` draw through the wrapper's own snippets, not the core options, so mountSnippet is what runs. -->
{#snippet item(ctx: ItemContentContext<Task>)}
  <span data-parent={parentValue}>{itemText(ctx)}</span>
{/snippet}

{#snippet tooltip(ctx: TimelineViewTooltipContext<Task>)}
  <span data-parent={parentValue}>{tooltipText(ctx)}</span>
{/snippet}

<TimelineView
  bind:this={timeline}
  {...rest}
  item={coreItem ? item : undefined}
  tooltip={coreTooltip ? tooltip : undefined}
  {preset}
  {date}
  {calendar}
  {label}
  {toolbar}
  {filter}
  {selection}
  defaultDuration={freshLength(tick)}
  onPresetChange={(p) => {
    options.onPresetChange?.(p);
    preset = p;
  }}
  onDateChange={(d) => {
    options.onDateChange?.(d);
    date = d;
  }}
/>
