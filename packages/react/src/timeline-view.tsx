'use client';

/**
 * React wrapper over the framework-free Timeline view. Changes of `preset`, `date`, `selection`, `calendar` and `filter` go through
 * the view's setters, so its scroll and focus survive them; `hideNonWorking` goes through the view's `update`, and
 * `title`, `itemColor` and a `defaultDuration` given as a function are passed once as a stable function that calls
 * the latest prop; a change of an option with none of those, a `defaultDuration` number included, recreates the view.
 * `renderItem` content and the description box from `renderTooltip` render through portals, inside the caller's React tree.
 */
import type { TooltipFactory } from '@flowact/dom';
import { timelineViewFirstView } from '@flowact/first-view';
import { createTimelineView, type ItemContentContext, type ItemContentFactory, type TimelineView as TimelineEngine, type TimelineViewOptions, type TimelineViewTooltipContext, type FirstViewOptions } from '@flowact/timeline-view';
import { useImperativeHandle, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { hostContent } from './first-view.ts';
import { useInLanguage } from './language.tsx';
import { given, keysOf, live as liveOf, picked, TIMELINE_VIEW } from './options.ts';
import { useRecreate } from './recreate.ts';
import { usePortals } from './portals.ts';
import { takesRef, useLayoutEffect } from './ref.ts';

export interface TimelineViewProps<R, L = unknown, P = unknown> extends Omit<TimelineViewOptions<R, L, P>, 'itemContent' | 'tooltip'> {
  /** Renders an item's content in its box, in place of its title. Whether it is set is read when the view is created. */
  readonly renderItem?: (ctx: ItemContentContext<R>) => ReactNode;
  /** Draws the description box of the item the pointer rests on or the keyboard focuses. Whether it is set is read when the view is created. */
  readonly renderTooltip?: (ctx: TimelineViewTooltipContext<R>) => ReactNode;
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `true`, or `{ rows, nonce }`: at most `rows` of them, default 50, and the CSP nonce of the table's `<style>`. Default none.
   */
  readonly firstView?: boolean | FirstViewOptions | undefined;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<TimelineEngine<R>>;
}

const CREATE = keysOf(TIMELINE_VIEW, 'recreate');
const LIVE = keysOf(TIMELINE_VIEW, 'live');
const UPDATE = keysOf(TIMELINE_VIEW, 'update');

export const TimelineView = /* @__PURE__ */ takesRef(function TimelineView<R, L = unknown, P = unknown>(asked: TimelineViewProps<R, L, P>): ReactNode {
  const props = useInLanguage('timelineView', asked);
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<TimelineEngine<R> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const portals = usePortals();
  /** What the view shows now, so a render applies only the props that changed. */
  const applied = useRef({ preset: props.preset, date: props.date, selection: props.selection });
  /** The `update` and `live` props as the view last read them, so a render that changed none asks it for nothing. */
  const live = useRef([...UPDATE.map((k) => props[k]), ...LIVE.map((k) => props[k])] as readonly unknown[]);
  const recreate = useRecreate([...CREATE.map((k) => props[k]), ...given(props, LIVE)]);

  useLayoutEffect(() => {
    const { renderItem, renderTooltip, className: _c, style: _s, ref: _r, firstView: _f, ...options } = latest.current;
    const itemContent: ItemContentFactory<R> = (el, ctx) => {
      const show = (c: ItemContentContext<R>): void => portals.set(el, () => latest.current.renderItem?.(c));
      show(ctx);
      return { update: show, destroy: () => portals.delete(el) };
    };
    const tooltip: TooltipFactory<TimelineViewTooltipContext<R>> = (box, ctx) => {
      const show = (c: TimelineViewTooltipContext<R>): void => portals.set(box, () => latest.current.renderTooltip?.(c));
      show(ctx);
      return { update: show, destroy: () => portals.delete(box) };
    };
    const view = createTimelineView<R, L, P>(host.current as HTMLDivElement, {
      ...options,
      ...liveOf(() => latest.current, LIVE),
      ...(renderItem && { itemContent }),
      ...(renderTooltip && { tooltip }),
      onPresetChange: (p) => latest.current.onPresetChange?.(p),
      onDateChange: (d) => latest.current.onDateChange?.(d),
      onSelectionChange: (c) => latest.current.onSelectionChange?.(c),
      onOpen: (o) => latest.current.onOpen?.(o),
      ...(latest.current.onMenu && { onMenu: (m) => latest.current.onMenu?.(m) }),
    });
    applied.current = { preset: options.preset, date: options.date, selection: options.selection };
    engine.current = view;
    return () => {
      engine.current = null;
      view.destroy();
      portals.clear();
    };
  }, recreate);

  useImperativeHandle(props.ref, () => engine.current as TimelineEngine<R>, recreate);

  useLayoutEffect(() => {
    const view = engine.current;
    const a = applied.current;
    if (!view) return;
    // A prop that follows the user's navigation through onPresetChange or onDateChange is already shown.
    if (props.preset !== a.preset && props.preset !== undefined && props.preset !== view.getPreset()) view.setPreset(props.preset);
    if (props.date !== a.date && props.date !== undefined && props.date !== view.getDate()) view.setDate(props.date);
    if (props.selection !== a.selection && props.selection) view.setSelection(props.selection);
    applied.current = { preset: props.preset, date: props.date, selection: props.selection };
    // Every render, as a render that builds the same calendar again passes a new object; the view reads what it holds.
    view.setCalendars({ ...(props.calendar && { calendar: props.calendar }) });
    view.setFilter(props.filter);
    // One draw for a render that toggled an option or passed a new inline function; none for any other render.
    const next = [...UPDATE.map((k) => props[k]), ...LIVE.map((k) => props[k])] as readonly unknown[];
    if (next.some((v, i) => v !== live.current[i])) view.update(picked(props, UPDATE));
    live.current = next;
  });

  return (
    <>
      <div ref={host} className={props.className} style={{ height: '100%', ...props.style }} {...hostContent(props.firstView, () => timelineViewFirstView(props, props.firstView))} />
      {portals.nodes()}
    </>
  );
});
