'use client';

/**
 * React wrapper over the framework-free scheduler. Changes of `view`, `date`, `selection`, `collapsed`, `calendar` and `filter` go through the
 * scheduler's setters, so its scroll and focus survive them; a new inline `filter` is a new function, so it draws (keep it stable to avoid that); `title`, `create`, `now`, `blocked`, `readOnly`, `canDrop` and `canLink` are passed once as a stable function that calls the latest prop, so a new inline function is one redraw at most;
 * a change of an option with neither recreates the scheduler, except `groups.onHiddenChange`, which is called from the latest props. `renderEvent`
 * and `renderResource` content and the `renderTooltip` description box render through portals, inside the caller's React tree; an `editor`
 * component renders into the event editor dialog the same way.
 */
import type { TooltipFactory } from '@flowact/dom';
import { schedulerFirstView } from '@flowact/first-view';
import { createScheduler, type EventContentContext, type EventContentFactory, type EventEditorFactory, type Occurrence, type Scheduler as SchedulerEngine, type SchedulerOptions, type SchedulerResourceContentFactory, type SchedulerResourceContext, type SchedulerTooltipContext, type FirstViewOptions } from '@flowact/scheduler';
import { createElement, useImperativeHandle, useRef, type ComponentType, type CSSProperties, type ReactNode, type Ref } from 'react';
import { hostContent } from './first-view.ts';
import { FOCUSABLE } from './grid.tsx';
import { useInLanguage } from './language.tsx';
import { given, keysOf, live as liveOf, SCHEDULER } from './options.ts';
import { useRecreate } from './recreate.ts';
import { usePortals, type Portals } from './portals.ts';
import { takesRef, useLayoutEffect } from './ref.ts';

export interface SchedulerEditorProps<R> {
  readonly record: R;
  readonly occurrence: Occurrence;
  /** Reports the draft as a patch of the record. Call on every change; Save writes the last patch reported. */
  readonly onChange: (draft: Partial<R>) => void;
}

export interface SchedulerProps<R, U = unknown> extends Omit<SchedulerOptions<R, U>, 'editor' | 'eventContent' | 'resourceContent' | 'tooltip'> {
  /** Replaces the default event editor with a React component. Whether it is set is read when the scheduler is created. */
  readonly editor?: ComponentType<SchedulerEditorProps<R>>;
  /** Replaces the default event editor with the core factory, `SchedulerOptions.editor`. Ignored when `editor` is set. Read when the scheduler is created. */
  readonly editorFactory?: EventEditorFactory<R>;
  /** Renders an event's content in every view, in place of its title and time. Whether it is set is read when the scheduler is created. */
  readonly renderEvent?: (ctx: EventContentContext<R>) => ReactNode;
  /** Renders a resource in its row or column header, in place of its name. Whether it is set is read when the scheduler is created. */
  readonly renderResource?: (ctx: SchedulerResourceContext<U>) => ReactNode;
  /** Draws the description box of the event the pointer rests on or the keyboard focuses. Whether it is set is read when the scheduler is created. */
  readonly renderTooltip?: (ctx: SchedulerTooltipContext<R>) => ReactNode;
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `true`, or `{ rows, nonce }`: at most `rows` of them, default 50, and the CSP nonce of the table's `<style>`. Default none.
   */
  readonly firstView?: boolean | FirstViewOptions | undefined;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<SchedulerEngine<R>>;
}

const CREATE = keysOf(SCHEDULER, 'recreate');
const LIVE = keysOf(SCHEDULER, 'live');
/** What of `groups` recreates the scheduler: all but `onHiddenChange`. */
const groupParts = <R,>(g: SchedulerOptions<R>['groups']): unknown[] => [g?.field, g?.list, g?.hidden, g?.color];

/**
 * The dialog opens before a portal can render, so it first focuses its own Cancel button; focus moves
 * into the editor once its control exists.
 */
function reactEditor<R>(portals: Portals, editor: () => ComponentType<SchedulerEditorProps<R>> | undefined): EventEditorFactory<R> {
  return (el, { record, occurrence }) => {
    let draft: Partial<R> = {};
    const onChange = (next: Partial<R>): void => void (draft = next);
    portals.set(el, () => {
      const Editor = editor();
      return Editor ? createElement(Editor, { record, occurrence, onChange }) : null;
    });
    portals.afterFlush(() => el.querySelector<HTMLElement>(`[autofocus], ${FOCUSABLE}`)?.focus());
    return { read: () => draft, destroy: () => portals.delete(el) };
  };
}

export const Scheduler = /* @__PURE__ */ takesRef(function Scheduler<R, U = unknown>(asked: SchedulerProps<R, U>): ReactNode {
  const props = useInLanguage('scheduler', asked);
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<SchedulerEngine<R> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const portals = usePortals();
  /** What the scheduler shows now, so a render applies only the props that changed. */
  const applied = useRef({ view: props.view, date: props.date, selection: props.selection, collapsed: props.collapsed });
  /** The `live` props as the scheduler last read them, so a render that passed no new one asks it for nothing. */
  const live = useRef(LIVE.map((k) => props[k]) as readonly unknown[]);
  const recreate = useRecreate([...CREATE.flatMap((k) => (k === 'groups' ? groupParts(props.groups) : [props[k]])), ...given(props, LIVE)]);

  useLayoutEffect(() => {
    const { renderEvent, renderResource, renderTooltip, editor, editorFactory, className: _c, style: _s, ref: _r, firstView: _f, ...options } = latest.current;
    const eventContent: EventContentFactory<R> = (el, ctx) => {
      const show = (c: EventContentContext<R>): void => portals.set(el, () => latest.current.renderEvent?.(c));
      show(ctx);
      return { update: show, destroy: () => portals.delete(el) };
    };
    const resourceContent: SchedulerResourceContentFactory<U> = (el, ctx) => {
      const show = (c: SchedulerResourceContext<U>): void => portals.set(el, () => latest.current.renderResource?.(c));
      show(ctx);
      return { update: show, destroy: () => portals.delete(el) };
    };
    const tooltip: TooltipFactory<SchedulerTooltipContext<R>> = (box, ctx) => {
      const show = (c: SchedulerTooltipContext<R>): void => portals.set(box, () => latest.current.renderTooltip?.(c));
      show(ctx);
      return { update: show, destroy: () => portals.delete(box) };
    };
    const scheduler = createScheduler<R, U>(host.current as HTMLDivElement, {
      ...options,
      ...liveOf(() => latest.current, LIVE),
      ...(editor ? { editor: reactEditor(portals, () => latest.current.editor) } : editorFactory && { editor: editorFactory }),
      ...(renderEvent && { eventContent }),
      ...(renderResource && { resourceContent }),
      ...(renderTooltip && { tooltip }),
      ...(options.groups && { groups: { ...options.groups, onHiddenChange: (hidden) => latest.current.groups?.onHiddenChange?.(hidden) } }),
      onViewChange: (v) => latest.current.onViewChange?.(v),
      onDateChange: (d) => latest.current.onDateChange?.(d),
      onSelectionChange: (c) => latest.current.onSelectionChange?.(c),
      onLinkSelectionChange: (c) => latest.current.onLinkSelectionChange?.(c),
      onCollapsedChange: (c) => latest.current.onCollapsedChange?.(c),
      onOpen: (o) => latest.current.onOpen?.(o),
      ...(latest.current.onMenu && { onMenu: (m) => latest.current.onMenu?.(m) }),
    });
    applied.current = { view: options.view, date: options.date, selection: options.selection, collapsed: options.collapsed };
    engine.current = scheduler;
    return () => {
      engine.current = null;
      scheduler.destroy();
      portals.clear();
    };
  }, recreate);

  useImperativeHandle(props.ref, () => engine.current as SchedulerEngine<R>, recreate);

  useLayoutEffect(() => {
    const scheduler = engine.current;
    const a = applied.current;
    if (!scheduler) return;
    // A prop that follows the user's navigation through onViewChange or onDateChange is already shown.
    if (props.view !== a.view && props.view !== undefined && props.view !== scheduler.getView()) scheduler.setView(props.view);
    if (props.date !== a.date && props.date !== undefined && props.date !== scheduler.getDate()) scheduler.setDate(props.date);
    if (props.selection !== a.selection && props.selection) scheduler.setSelection(props.selection);
    if (props.collapsed !== a.collapsed && props.collapsed) scheduler.setCollapsed(props.collapsed);
    applied.current = { view: props.view, date: props.date, selection: props.selection, collapsed: props.collapsed };
    // Every render, as a render that builds the same calendar again passes a new object; the scheduler reads what it
    // holds. The resource calendars come with `resources`, which recreates.
    scheduler.setCalendars({ ...(props.calendar && { calendar: props.calendar }), ...(props.resources?.calendars && { calendars: props.resources.calendars }) });
    // A new inline `filter` is a new function, so this draws; keep `filter` stable (`useCallback`) to pay nothing for
    // a render that did not change it, as Kanban and the Timeline view also ask. A render that changed both it and an
    // inline `title` draws twice.
    scheduler.setFilter(props.filter);
    // One draw for a render that passed a new inline `title`, `create`, `now`, `blocked`, `readOnly`, `canDrop` or `canLink`.
    const next = LIVE.map((k) => props[k]) as readonly unknown[];
    if (next.some((v, i) => v !== live.current[i])) scheduler.update();
    live.current = next;
  });

  return (
    <>
      <div ref={host} className={props.className} style={{ height: '100%', ...props.style }} {...hostContent(props.firstView, () => schedulerFirstView(props, props.firstView))} />
      {portals.nodes()}
    </>
  );
});
