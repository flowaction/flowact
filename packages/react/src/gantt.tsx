'use client';

/**
 * React wrapper over the framework-free Gantt. Changes of `zoom`, `columnState`, `selection`, `markers`, `layers`,
 * `alternative`, `baselines`, `calendar` and `calendars` go through the Gantt's setters, so its scroll, collapse state, and focus survive them; `critical`, `slack`, `constraints`,
 * `conflictChoices`, `hideNonWorking`, `readOnly`, `today` and `project` go through its `update`, and `barColor` and
 * `create` are passed once as a stable function that calls the latest prop, so a new inline function is one redraw at
 * most; a change of an option with none of those, `columns` included, recreates the Gantt. Cells of columns with `cell`, bar content from
 * `renderBar`, and the description box from `renderTooltip`, render through portals, inside the caller's React tree.
 */
import type { TooltipFactory } from '@flowact/dom';
import { ganttFirstView } from '@flowact/first-view';
import { createGantt, type BarContentContext, type BarContentFactory, type Gantt as GanttEngine, type GanttOptions, type GanttTooltipContext, type FirstViewOptions } from '@flowact/gantt';
import { useImperativeHandle, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { hostContent } from './first-view.ts';
import { cellColumns, type GridColumn } from './grid.tsx';
import { useInLanguage } from './language.tsx';
import { GANTT, given, keysOf, live as liveOf, picked } from './options.ts';
import { useRecreate } from './recreate.ts';
import { usePortals } from './portals.ts';
import { takesRef, useLayoutEffect } from './ref.ts';

export interface GanttProps<R> extends Omit<GanttOptions<R>, 'columns' | 'barContent' | 'tooltip'> {
  readonly columns: readonly GridColumn<R>[];
  /** Draws the content of every bar, in place of the empty bar. Whether it is set is read when the Gantt is created. */
  readonly renderBar?: (ctx: BarContentContext<R>) => ReactNode;
  /** Draws the description box of the bar the pointer rests on or the keyboard focuses. Whether it is set is read when the Gantt is created. */
  readonly renderTooltip?: (ctx: GanttTooltipContext<R>) => ReactNode;
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `true`, or `{ rows, nonce }`: at most `rows` of them, default 50, and the CSP nonce of the table's `<style>`. Default none.
   */
  readonly firstView?: boolean | FirstViewOptions | undefined;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<GanttEngine<R>>;
}

const CREATE = keysOf(GANTT, 'recreate');
const LIVE = keysOf(GANTT, 'live');
const UPDATE = keysOf(GANTT, 'update');

export const Gantt = /* @__PURE__ */ takesRef(function Gantt<R>(asked: GanttProps<R>): ReactNode {
  const props = useInLanguage('gantt', asked);
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<GanttEngine<R> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const portals = usePortals();
  /** What the Gantt shows now, so a render applies only the props that changed. */
  const applied = useRef({ zoom: props.zoom, columnState: props.columnState, selection: props.selection, collapsed: props.collapsed, markers: props.markers, statusDate: props.statusDate, layers: props.layers, alternative: props.alternative, baselines: props.baselines, calendar: props.calendar, calendars: props.calendars });
  /** The `update` and `live` props as the Gantt last read them, so a render that changed none asks it for nothing. */
  const live = useRef([...UPDATE.map((k) => props[k]), ...LIVE.map((k) => props[k])] as readonly unknown[]);
  const recreate = useRecreate([...CREATE.map((k) => props[k]), ...given(props, LIVE)]);

  useLayoutEffect(() => {
    const { renderBar, renderTooltip, className: _c, style: _s, ref: _r, firstView: _f, ...options } = latest.current;
    const barContent: BarContentFactory<R> = (el, ctx) => {
      const show = (c: BarContentContext<R>): void => portals.set(el, () => latest.current.renderBar?.(c));
      show(ctx);
      return { update: show, destroy: () => portals.delete(el) };
    };
    const tooltip: TooltipFactory<GanttTooltipContext<R>> = (box, ctx) => {
      const show = (c: GanttTooltipContext<R>): void => portals.set(box, () => latest.current.renderTooltip?.(c));
      show(ctx);
      return { update: show, destroy: () => portals.delete(box) };
    };
    const gantt = createGantt<R>(host.current as HTMLDivElement, {
      ...options,
      ...liveOf(() => latest.current, LIVE),
      ...(renderBar && { barContent }),
      ...(renderTooltip && { tooltip }),
      columns: cellColumns(options.columns, portals),
      onColumnStateChange: (s) => latest.current.onColumnStateChange?.(s),
      onZoomChange: (z) => latest.current.onZoomChange?.(z),
      onSelectionChange: (c) => latest.current.onSelectionChange?.(c),
      onCollapsedChange: (c) => latest.current.onCollapsedChange?.(c),
      onLinkSelectionChange: (c) => latest.current.onLinkSelectionChange?.(c),
      onLoadSelectionChange: (c) => latest.current.onLoadSelectionChange?.(c),
      onOpen: (o) => latest.current.onOpen?.(o),
      ...(latest.current.onMenu && { onMenu: (m) => latest.current.onMenu?.(m) }),
    });
    applied.current = { zoom: options.zoom, columnState: options.columnState, selection: options.selection, collapsed: options.collapsed, markers: options.markers, statusDate: options.statusDate, layers: options.layers, alternative: options.alternative, baselines: options.baselines, calendar: options.calendar, calendars: options.calendars };
    engine.current = gantt;
    return () => {
      engine.current = null;
      gantt.destroy();
      portals.clear();
    };
  }, recreate);

  useImperativeHandle(props.ref, () => engine.current as GanttEngine<R>, recreate);

  useLayoutEffect(() => {
    const gantt = engine.current;
    const a = applied.current;
    if (!gantt) return;
    if (props.zoom !== a.zoom && props.zoom !== undefined) gantt.setZoom(props.zoom);
    if (props.columnState !== a.columnState && props.columnState) gantt.setColumnState(props.columnState);
    if (props.selection !== a.selection && props.selection) gantt.setSelection(props.selection);
    if (props.collapsed !== a.collapsed && props.collapsed) gantt.setCollapsed(props.collapsed);
    if (props.markers !== a.markers) gantt.setMarkers(props.markers ?? []);
    if (props.statusDate !== a.statusDate) gantt.setStatusDate(props.statusDate ?? null);
    if (props.layers !== a.layers) gantt.setLayers(props.layers ?? []);
    if (props.alternative !== a.alternative) gantt.setAlternative(props.alternative ?? null);
    if (props.baselines !== a.baselines) gantt.setBaselines(props.baselines);
    // By value in the Gantt, so a new WorkCalendar on every render redraws nothing.
    if (props.calendar !== a.calendar || props.calendars !== a.calendars) gantt.setCalendars({ calendar: props.calendar, ...(props.calendars && { calendars: props.calendars }) });
    applied.current = { zoom: props.zoom, columnState: props.columnState, selection: props.selection, collapsed: props.collapsed, markers: props.markers, statusDate: props.statusDate, layers: props.layers, alternative: props.alternative, baselines: props.baselines, calendar: props.calendar, calendars: props.calendars };
    // One draw for a render that toggled an option or passed a new inline function; none for any other render.
    const next = [...UPDATE.map((k) => props[k]), ...LIVE.map((k) => props[k])] as readonly unknown[];
    // Only the changed keys: `unloaded` handed over at all, the same function too, counts the schedule again.
    if (next.some((v, i) => v !== live.current[i])) gantt.update(picked(props, UPDATE.filter((_, i) => next[i] !== live.current[i])));
    live.current = next;
  });

  return (
    <>
      <div ref={host} className={props.className} style={{ height: '100%', ...props.style }} {...hostContent(props.firstView, () => ganttFirstView(props, props.firstView))} />
      {portals.nodes()}
    </>
  );
});
