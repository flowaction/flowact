<!-- The Gantt page's scenario through the Svelte wrapper, with Days cells from a snippet that read a value set above the Gantt. -->
<script lang="ts">
  import type { Scalar } from '@flowact/data';
  import type { Gantt as GanttEngine, GanttTooltipContext } from '@flowact/gantt';
  import type { ScheduleCalendars } from '@flowact/scheduling';
  import { Gantt, type GanttExports } from '@flowact/svelte';
  import { setContext } from 'svelte';
  import DaysCell from './days-cell.svelte';
  import { barText, inlinePage, inlineZoomLevels, liveColor, liveLock, livePage, options, tooltipText, type Row } from './gantt-setup.ts';

  const parentValue = 'parent';
  setContext('parent-value', parentValue);
  // `?barContent` and `?tooltip` are read once: each snippet goes in only when the page asked for that content.
  const { barContent: coreBar, tooltip: coreTooltip, ...rest } = options;
  let zoom = $state(options.zoom);
  let columnState = $state.raw(options.columnState);
  let selection = $state.raw(options.selection);
  let markers = $state.raw(options.markers);
  let statusDate = $state.raw(options.statusDate);
  let layers = $state.raw(options.layers);
  let alternative = $state.raw(options.alternative ?? null);
  let baselines = $state.raw(options.baselines);
  let collapsed = $state.raw(options.collapsed);
  let cals = $state.raw<ScheduleCalendars>({ calendar: options.calendar, ...(options.calendars && { calendars: options.calendars }) });
  let columns = $state.raw(options.columns);
  let timeEditorMessages = $state.raw(options.timeEditorMessages);
  let messages = $state.raw(options.messages);
  // `?live`: `critical` and `hideNonWorking` from state, `barColor` a new inline function on every render.
  let critical = $state(Boolean(options.critical));
  let hideNonWorking = $state(Boolean(options.hideNonWorking));
  let color = $state('teal');
  let locked = $state<readonly string[]>([]);
  let tick = $state(0);
  /**
   * Reading `tick` is what makes `bump` render again with a new inline `barColor` and nothing else changed. Each one
   * is its own prop: a spread of a fresh object makes every prop of the component read that object, so a new one
   * would recreate the Gantt whatever the wrapper does.
   */
  const liveColorProp = $derived(livePage ? (void tick, liveColor(color)) : rest.barColor);
  const liveLockProp = $derived(livePage ? (void tick, liveLock(locked)) : rest.readOnly);
  /** `?inline`: the same levels in a new array on every render, read with `tick` so `bump` passes one. */
  const inlineLevels = $derived(inlinePage ? (void tick, inlineZoomLevels()) : rest.zoomLevels);
  let gantt: GanttExports | undefined;

  export const setZoom = (name: string): void => void (zoom = name);
  export const setColumnState = (s: typeof columnState): void => void (columnState = s);
  export const setSelection = (ids: typeof selection): void => void (selection = ids);
  export const setMarkers = (m: typeof markers): void => void (markers = m);
  export const setStatusDate = (at: typeof statusDate): void => void (statusDate = at);
  export const setLayers = (l: typeof layers): void => void (layers = l);
  export const setAlternative = (a: typeof alternative): void => void (alternative = a);
  export const setBaselines = (b: typeof baselines): void => void (baselines = b);
  export const setCollapsed = (rows: typeof collapsed): void => void (collapsed = rows);
  export const setCalendars = (c: ScheduleCalendars): void => void (cals = c);
  export const setColumns = (n: number): void => void (columns = options.columns.slice(0, n));
  export const setTimeEditorMessages = (m: typeof timeEditorMessages): void => void (timeEditorMessages = m);
  export const setMessages = (m: typeof messages): void => void (messages = m);
  export const setCritical = (on: boolean): void => void (critical = on);
  export const setHideNonWorking = (on: boolean): void => void (hideNonWorking = on);
  export const setBarColor = (c: string): void => void (color = c);
  export const setReadOnly = (ids: readonly string[]): void => void (locked = ids);
  export const bump = (): void => void (tick += 1);
  export const engine = (): GanttEngine | null | undefined => gantt?.engine();
</script>

{#snippet days({ value }: { value: Scalar })}
  <DaysCell {value} />
{/snippet}

<!-- `?barContent` draws a bar through the wrapper's own snippet, not the core option, so mountSnippet is what runs. -->
{#snippet bar(ctx: { record: Row; info: { progress?: number } })}
  <span data-parent={parentValue}>{barText(ctx)}</span>
{/snippet}

<!-- `?tooltip` draws the description box through the wrapper's own snippet, not the core option, so mountSnippet is what runs. -->
{#snippet tooltip(ctx: GanttTooltipContext<Row>)}
  <span data-parent={parentValue}>{tooltipText(ctx)}</span>
{/snippet}

<Gantt bind:this={gantt} {...rest} {...(coreBar ? { bar } : {})} {...(coreTooltip ? { tooltip } : {})} {zoom} {columnState} {selection} {markers} {statusDate} {layers} {alternative} {baselines} {collapsed} {columns} {timeEditorMessages} {messages} calendar={cals.calendar} calendars={cals.calendars} cells={{ duration: days }} critical={livePage ? critical : rest.critical} hideNonWorking={livePage ? hideNonWorking : rest.hideNonWorking} barColor={liveColorProp} readOnly={liveLockProp} zoomLevels={inlineLevels} />
