import type { Minute, WorkCalendar } from '@flowact/scheduling';
import type { LinkType } from './links.ts';
import { addUnits, minuteAt, roundTo, unitStart, xOf, type TimeScale, type UnitStep } from './scale.ts';

export type ItemDragMode = 'move' | 'resize-start' | 'resize-end';
export type BarSide = 'start' | 'end';

/** What the pointer went down on. */
export type Grab<Id> =
  | { readonly mode: ItemDragMode; readonly id: Id; readonly start: Minute; readonly end: Minute; readonly row: number }
  | { readonly mode: 'link'; readonly id: Id; readonly side: BarSide };

export interface ItemPreview {
  readonly kind: 'item';
  readonly start: Minute;
  readonly end: Minute;
  readonly row: number;
}

export interface LinkPreview<Id> {
  readonly kind: 'link';
  /** Pointer position, the loose end of the link being drawn. */
  readonly x: number;
  readonly y: number;
  /** The link handle under the pointer, if any. */
  readonly over: LinkHandle<Id> | null;
}

export interface LinkHandle<Id> {
  readonly id: Id;
  readonly side: BarSide;
}

export type DragChange<Id> =
  | { readonly kind: 'item'; readonly mode: ItemDragMode; readonly id: Id; readonly start: Minute; readonly end: Minute; readonly row: number }
  | { readonly kind: 'link'; readonly source: Id; readonly target: Id; readonly type: LinkType };

export type DragState<Id> =
  | { readonly kind: 'idle' }
  /** Pointer down, not yet past the threshold. Releasing here is a click. */
  | { readonly kind: 'pending'; readonly grab: Grab<Id>; readonly x: number; readonly y: number }
  | {
      readonly kind: 'dragging';
      readonly grab: Grab<Id>;
      /** Pointer x at grab, NaN for a keyboard grab. */
      readonly x: number;
      readonly preview: ItemPreview | LinkPreview<Id>;
    }
  | { readonly kind: 'cancelled'; readonly grab: Grab<Id> }
  | { readonly kind: 'committed'; readonly grab: Grab<Id>; readonly change: DragChange<Id> };

export type DragKey = 'Escape' | 'Enter' | 'ArrowLeft' | 'ArrowRight';

export type DragEvent<Id> =
  | { readonly type: 'down'; readonly x: number; readonly y: number; readonly grab: Grab<Id> }
  /** Keyboard pick-up of a focused bar: dragging at once, moved by arrow keys. */
  | { readonly type: 'grab'; readonly grab: ItemGrab<Id> }
  /** `row`: the row under the pointer, honored by `move`. `over`: the link handle under the pointer. */
  | { readonly type: 'move'; readonly x: number; readonly y: number; readonly row?: number; readonly over?: LinkHandle<Id> | null }
  | { readonly type: 'up'; readonly x: number; readonly y: number; readonly row?: number; readonly over?: LinkHandle<Id> | null }
  | { readonly type: 'key'; readonly key: DragKey }
  /** Pointer capture lost or `pointercancel`. */
  | { readonly type: 'cancel' };

export interface DragConfig {
  readonly scale: TimeScale;
  /** Edges snap to the nearest boundary of this unit. Absent: whole minutes. */
  readonly snap?: UnitStep;
  /** Starts snap forward to working time, ends back to it, and a move keeps the working duration. */
  readonly calendar?: WorkCalendar;
  /** Pointer travel in px before a press becomes a drag. Default 4. */
  readonly threshold?: number;
}

export const IDLE: DragState<never> = { kind: 'idle' };

const LINK_TYPES: Record<`${BarSide}-${BarSide}`, LinkType> = { 'end-start': 'FS', 'start-start': 'SS', 'end-end': 'FF', 'start-end': 'SF' };

export type ItemGrab<Id> = Extract<Grab<Id>, { mode: ItemDragMode }>;

function snapped(config: DragConfig, t: number): Minute {
  const m = Math.round(t) as Minute;
  return config.snap ? roundTo(config.snap, m, config.scale.weekStart, config.scale.calendarSystem) : m;
}

/** The preview for the dragged edge at raw time `edge` (the start for move and resize-start, the end for resize-end). */
function itemAt<Id>(config: DragConfig, grab: ItemGrab<Id>, edge: number, row: number): ItemPreview {
  const cal = config.calendar;
  const t = snapped(config, edge);
  switch (grab.mode) {
    case 'move': {
      const start = cal ? cal.next(t) : t;
      const end = cal ? cal.add(start, cal.workBetween(grab.start, grab.end)) : ((start + grab.end - grab.start) as Minute);
      return { kind: 'item', start, end, row };
    }
    case 'resize-start': {
      const start = cal ? cal.next(t) : t;
      return { kind: 'item', start: start > grab.end ? grab.end : start, end: grab.end, row: grab.row };
    }
    case 'resize-end': {
      const end = cal ? cal.previous(t) : t;
      return { kind: 'item', start: grab.start, end: end < grab.start ? grab.start : end, row: grab.row };
    }
  }
}

const edgeOf = (mode: ItemDragMode, p: ItemPreview): Minute => (mode === 'resize-end' ? p.end : p.start);
const sameItem = (a: ItemPreview, b: ItemPreview): boolean => a.start === b.start && a.end === b.end && a.row === b.row;
const origin = <Id>(g: ItemGrab<Id>): ItemPreview => ({ kind: 'item', start: g.start, end: g.end, row: g.row });

/** One arrow key: the next snapped position in that direction that differs from the current one. */
function nudge<Id>(config: DragConfig, grab: ItemGrab<Id>, shown: ItemPreview, dir: 1 | -1): ItemPreview {
  // An item with no length at the end of a working day is at the same work position as the next working start, where a
  // schedule puts it back. It is walked from there, or its first step would land on where it already is.
  const working = grab.mode === 'move' && shown.start === shown.end ? config.calendar?.next(shown.start) : undefined;
  const current = working === undefined ? shown : { ...shown, start: working, end: working };
  const unit = config.snap ?? { unit: 'minute' };
  // Walk from the cell boundary behind the edge. The nearest boundary of an edge past mid-cell is ahead of it, so a
  // walk from there skips a cell on its first step.
  const at = Math.round(edgeOf(grab.mode, current)) as Minute;
  const { weekStart, calendarSystem } = config.scale;
  const cell = unitStart(unit, at, weekStart, calendarSystem);
  let edge = dir < 0 && cell < at ? addUnits(unit, cell, 1, calendarSystem) : cell;
  // Limit: bounded walk over snap cells; a calendar with a working gap wider than this many cells stops the nudge there.
  for (let i = 0; i < 1000; i++) {
    edge = addUnits(unit, edge, dir, calendarSystem);
    const next = itemAt(config, grab, edge, current.row);
    if (!sameItem(next, current)) return next;
  }
  return shown;
}

function finish<Id>(grab: Grab<Id>, preview: ItemPreview | LinkPreview<Id>): DragState<Id> {
  if (grab.mode === 'link' || preview.kind === 'link') {
    if (grab.mode !== 'link' || preview.kind !== 'link') return { kind: 'cancelled', grab };
    const over = preview.over;
    if (!over || over.id === grab.id) return { kind: 'cancelled', grab };
    return { kind: 'committed', grab, change: { kind: 'link', source: grab.id, target: over.id, type: LINK_TYPES[`${grab.side}-${over.side}`] } };
  }
  if (sameItem(preview, origin(grab))) return { kind: 'cancelled', grab };
  return { kind: 'committed', grab, change: { kind: 'item', mode: grab.mode, id: grab.id, start: preview.start, end: preview.end, row: preview.row } };
}

function pointerPreview<Id>(config: DragConfig, grab: Grab<Id>, x0: number, e: { x: number; y: number; row?: number; over?: LinkHandle<Id> | null }, prev: ItemPreview | LinkPreview<Id> | null): ItemPreview | LinkPreview<Id> {
  if (grab.mode === 'link') return { kind: 'link', x: e.x, y: e.y, over: e.over ?? null };
  const row = grab.mode === 'move' ? (e.row ?? (prev?.kind === 'item' ? prev.row : grab.row)) : grab.row;
  const edge = grab.mode === 'resize-end' ? grab.end : grab.start;
  return itemAt(config, grab, minuteAt(config.scale, xOf(config.scale, edge) + e.x - x0), row);
}

/**
 * The drag session as a pure transition. Feed it pointer and key events; render `preview` while
 * dragging; act on `committed`. Nothing here writes data or runs the scheduler. Terminal states
 * (`cancelled`, `committed`) take a new `down` or `grab` like `idle`.
 */
export function dragStep<Id>(state: DragState<Id>, event: DragEvent<Id>, config: DragConfig): DragState<Id> {
  switch (state.kind) {
    case 'idle':
    case 'cancelled':
    case 'committed':
      if (event.type === 'down') return { kind: 'pending', grab: event.grab, x: event.x, y: event.y };
      if (event.type === 'grab') return { kind: 'dragging', grab: event.grab, x: Number.NaN, preview: origin(event.grab) };
      return state;
    case 'pending': {
      const { grab } = state;
      switch (event.type) {
        case 'move': {
          if (Math.hypot(event.x - state.x, event.y - state.y) < (config.threshold ?? 4)) return state;
          return { kind: 'dragging', grab, x: state.x, preview: pointerPreview(config, grab, state.x, event, null) };
        }
        case 'up':
          return { kind: 'idle' };
        case 'key':
          return event.key === 'Escape' ? { kind: 'cancelled', grab } : state;
        case 'cancel':
          return { kind: 'cancelled', grab };
        case 'down':
        case 'grab':
          return state;
      }
    }
    case 'dragging': {
      const { grab, x, preview } = state;
      switch (event.type) {
        case 'move':
          if (Number.isNaN(x)) return state;
          return { ...state, preview: pointerPreview(config, grab, x, event, preview) };
        case 'up':
          if (Number.isNaN(x)) return state;
          return finish(grab, pointerPreview(config, grab, x, event, preview));
        case 'key':
          if (event.key === 'Escape') return { kind: 'cancelled', grab };
          if (event.key === 'Enter') return finish(grab, preview);
          if (grab.mode === 'link' || preview.kind !== 'item') return state;
          return { ...state, preview: nudge(config, grab, preview, event.key === 'ArrowRight' ? 1 : -1) };
        case 'cancel':
          return { kind: 'cancelled', grab };
        case 'down':
        case 'grab':
          return state;
      }
    }
  }
}
