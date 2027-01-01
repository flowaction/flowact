'use client';

/**
 * React wrapper over the framework-free Kanban board. Changes of `columns`, `lanes`, `filter`, `sort`,
 * `selection` and `cardHeight` go through the board's setters, so the board, its scroll, selection, and focus survive
 * them; `overdue` goes through the board's `update` and `now` is passed once as a stable function that calls the latest prop;
 * a change of an option with neither recreates the board. Board events arrive as the
 * `on<Event>` callback props. Cards render through portals into the board's card elements, inside the
 * caller's React tree; an `editor` component renders into the board's editor dialog the same way.
 */
import { kanbanFirstView } from '@flowact/first-view';
import { createKanban, type CardEditorFactory, type CardField, type Kanban as KanbanEngine, type KanbanOptions, type KanbanFirstView } from '@flowact/kanban';
import { createElement, useImperativeHandle, useRef, type ComponentType, type CSSProperties, type ReactNode, type Ref } from 'react';
import { hostContent } from './first-view.ts';
import { FOCUSABLE } from './grid.tsx';
import { useInLanguage } from './language.tsx';
import { given, KANBAN, keysOf, live as liveOf, picked } from './options.ts';
import { useRecreate } from './recreate.ts';
import { usePortals, type Portals } from './portals.ts';
import { takesRef, useLayoutEffect } from './ref.ts';

export interface KanbanEditorProps<R> {
  readonly record: R;
  /** The board's `fields` prop. */
  readonly fields: readonly CardField<R>[];
  /** Reports the draft as a patch of the record. Call on every change; Save writes the last patch reported. */
  readonly onChange: (draft: Partial<R>) => void;
}

export interface KanbanProps<R> extends Omit<KanbanOptions<R>, 'card' | 'editor'> {
  readonly renderCard: (record: R, index: number) => ReactNode;
  /** Replaces the default card editor. Whether it is set is read when the board is created. */
  readonly editor?: ComponentType<KanbanEditorProps<R>>;
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `card` gives the text of a card, which only the app knows. At most `rows` cards in a cell, default 50; `nonce` is the CSP nonce of the table's `<style>`. Default none.
   */
  readonly firstView?: KanbanFirstView<R> | undefined;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<KanbanEngine<R>>;
}

const CREATE = keysOf(KANBAN, 'recreate');
const LIVE = keysOf(KANBAN, 'live');
const UPDATE = keysOf(KANBAN, 'update');

/**
 * The dialog opens before a portal can render, so it first focuses its own Cancel button; focus moves
 * into the editor once its control exists.
 */
function reactEditor<R>(portals: Portals, editor: () => ComponentType<KanbanEditorProps<R>> | undefined): CardEditorFactory<R> {
  return (el, { record, fields }) => {
    let draft: Partial<R> = {};
    const onChange = (next: Partial<R>): void => void (draft = next);
    portals.set(el, () => {
      const Editor = editor();
      return Editor ? createElement(Editor, { record, fields, onChange }) : null;
    });
    portals.afterFlush(() => el.querySelector<HTMLElement>(`[autofocus], ${FOCUSABLE}`)?.focus());
    return { read: () => draft, destroy: () => portals.delete(el) };
  };
}

export const Kanban = /* @__PURE__ */ takesRef(function Kanban<R>(asked: KanbanProps<R>): ReactNode {
  const props = useInLanguage('kanban', asked);
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<KanbanEngine<R> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const portals = usePortals();
  /** What the board shows now, so a render applies only the props that changed. */
  const applied = useRef({ columns: props.columns, lanes: props.lanes, filter: props.filter, sort: props.sort, cardHeight: props.cardHeight, selection: props.selection, collapsed: props.collapsed });
  /** The `update` and `live` props as the board last read them, so a render that changed none asks it for nothing. */
  const live = useRef([...UPDATE.map((k) => props[k]), ...LIVE.map((k) => props[k])] as readonly unknown[]);
  const recreate = useRecreate([...CREATE.map((k) => props[k]), ...given(props, LIVE)]);

  useLayoutEffect(() => {
    const { renderCard: _render, editor, className: _c, style: _s, ref: _r, firstView: _f, ...options } = latest.current;
    const board = createKanban<R>(host.current as HTMLDivElement, {
      ...options,
      ...liveOf(() => latest.current, LIVE),
      ...(editor && { editor: reactEditor(portals, () => latest.current.editor) }),
      onSelectionChange: (e) => latest.current.onSelectionChange?.(e),
      onOpen: (o) => latest.current.onOpen?.(o),
      ...(latest.current.onMenu && { onMenu: (m) => latest.current.onMenu?.(m) }),
      onFocusChange: (e) => latest.current.onFocusChange?.(e),
      onDragStart: (e) => latest.current.onDragStart?.(e),
      onDragCancel: (e) => latest.current.onDragCancel?.(e),
      onMove: (e) => latest.current.onMove?.(e),
      onMoveRefused: (e) => latest.current.onMoveRefused?.(e),
      onCollapsedChange: (e) => latest.current.onCollapsedChange?.(e),
      onColumnChange: (e) => latest.current.onColumnChange?.(e),
      card: (el) => ({
        update: (record, index) => portals.set(el, () => latest.current.renderCard(record, index)),
        flush: portals.flush,
        destroy: () => portals.delete(el),
      }),
    });
    applied.current = { columns: options.columns, lanes: options.lanes, filter: options.filter, sort: options.sort, cardHeight: options.cardHeight, selection: options.selection, collapsed: options.collapsed };
    engine.current = board;
    return () => {
      engine.current = null;
      board.destroy();
      portals.clear();
    };
  }, recreate);

  useImperativeHandle(props.ref, () => engine.current as KanbanEngine<R>, recreate);

  useLayoutEffect(() => {
    const board = engine.current;
    const a = applied.current;
    if (!board) return;
    if (props.columns !== a.columns) board.setColumns(props.columns);
    if (props.lanes !== a.lanes) board.setLanes(props.lanes ?? []);
    if (props.filter !== a.filter) board.setFilter(props.filter);
    if (props.sort !== a.sort) board.setSort(props.sort ?? null);
    if (props.cardHeight !== a.cardHeight) board.setCardHeight(props.cardHeight);
    if (props.selection && props.selection !== a.selection) board.setSelection(props.selection);
    if (props.collapsed && props.collapsed !== a.collapsed) board.setCollapsed(props.collapsed);
    applied.current = { columns: props.columns, lanes: props.lanes, filter: props.filter, sort: props.sort, cardHeight: props.cardHeight, selection: props.selection, collapsed: props.collapsed };
    // One draw for a render that toggled an option or passed a new inline function; none for any other render.
    const next = [...UPDATE.map((k) => props[k]), ...LIVE.map((k) => props[k])] as readonly unknown[];
    if (next.some((v, i) => v !== live.current[i])) board.update(picked(props, UPDATE));
    live.current = next;
  });

  return (
    <>
      <div ref={host} className={props.className} style={{ height: '100%', ...props.style }} {...hostContent(props.firstView, () => kanbanFirstView(props, props.firstView!))} />
      {portals.nodes()}
    </>
  );
});
