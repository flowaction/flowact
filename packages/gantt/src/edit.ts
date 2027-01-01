import type { Id } from '@flowact/data';
import { moveSegment, resizeSegment, shiftSegments, type Minute, type Refusal, type Segment, type SegmentWrite, type WorkCalendar } from '@flowact/scheduling';
import { addUnits, unitStart, type ItemDragMode, type UnitStep } from '@flowact/timeline';

export interface Span {
  readonly start: Minute;
  readonly end: Minute;
}

/**
 * Why an edit was not saved. `duplicate`: a link of that type between those tasks exists. `self`: a link from a task
 * to itself. `subtree`: a row dropped into its own subtree.
 */
export type GanttRefusal = Refusal | { readonly kind: 'duplicate' } | { readonly kind: 'self' } | { readonly kind: 'subtree' };

// Limit: bounded walk over snap cells, as in dragStep's nudge; a non-working gap wider than this stops the clamp there.
const MAX_CELLS = 1000;

/**
 * Keeps a resized task at least one snap unit long, measured from the fixed edge: a resize-end ends no earlier than
 * the last working instant of the first cell that has work after `start`, a resize-start starts no later than the
 * first working minute of the last cell with work before `end`. A move keeps its length, so it passes through.
 */
export function clampSpan(mode: ItemDragMode, span: Span, unit: UnitStep, calendar: WorkCalendar, weekStart = 1, calendarSystem?: string): Span {
  if (mode === 'resize-end') {
    let cell = unitStart(unit, span.start, weekStart, calendarSystem);
    for (let i = 0; i < MAX_CELLS; i++) {
      cell = addUnits(unit, cell, 1, calendarSystem);
      const min = calendar.previous(cell);
      if (min > span.start) return span.end < min ? { start: span.start, end: min } : span;
    }
  } else if (mode === 'resize-start') {
    let cell = unitStart(unit, (span.end - 1) as Minute, weekStart, calendarSystem);
    for (let i = 0; i < MAX_CELLS; i++) {
      const max = calendar.next(cell);
      if (max < span.end) return span.start > max ? { start: max, end: span.end } : span;
      cell = addUnits(unit, cell, -1, calendarSystem);
    }
  }
  return span;
}

/** What a drag of a split task holds: its whole bar, which moves every segment as one block, or one segment. */
export type SegmentHold = { readonly kind: 'block' } | { readonly kind: 'segment'; readonly index: number };

/**
 * The segments `list` of a split task after a drag holding `hold` put the held span at `at`: the whole span moved
 * for a block, else that segment moved or resized in `mode`. A segment stops where it touches a neighbor and merges
 * with it there. A caller that snaps clamps `at` to one snap unit (`clampSpan`) first.
 */
export function dragSegments(cal: WorkCalendar, list: readonly Segment[], hold: SegmentHold, mode: ItemDragMode, at: Span): SegmentWrite {
  if (hold.kind === 'block') return { segments: shiftSegments(cal, list, cal.workBetween(list[0]!.start, at.start)) };
  if (mode === 'move') return moveSegment(cal, list, hold.index, at.start);
  return mode === 'resize-end' ? resizeSegment(cal, list, hold.index, 'end', at.end) : resizeSegment(cal, list, hold.index, 'start', at.start);
}

/** A segment of a split task on screen: its ends in px and its work minutes. */
export interface SegmentBox {
  readonly x0: number;
  readonly x1: number;
  readonly work: number;
}

/** Where progress `share` (0 to 1) of the work of `boxes` ends: each segment fills by its work over its width, first to last. */
export function fillX(boxes: readonly SegmentBox[], share: number): number {
  let rest = Math.min(Math.max(share, 0), 1) * boxes.reduce((sum, b) => sum + b.work, 0);
  for (const b of boxes) {
    if (rest <= b.work) return b.x0 + (b.work > 0 ? ((b.x1 - b.x0) * rest) / b.work : 0);
    rest -= b.work;
  }
  return boxes.at(-1)?.x1 ?? 0;
}

/** The progress whose fill ends at `x` (`fillX`); an `x` in a gap counts as the end of the segment before it. */
export function shareAt(boxes: readonly SegmentBox[], x: number): number {
  let total = 0;
  let done = 0;
  for (const b of boxes) {
    total += b.work;
    if (x >= b.x1) done += b.work;
    else if (x > b.x0) done += (b.work * (x - b.x0)) / (b.x1 - b.x0);
  }
  return total > 0 ? done / total : 0;
}

/** A path `from` ... `to` along `next`, or null. Adding the link `to -> from` would close it into a cycle. */
export function findPath(next: (id: Id) => Iterable<Id>, from: Id, to: Id): Id[] | null {
  const back = new Map<Id, Id | null>([[from, null]]);
  const queue = [from];
  for (let k = 0; k < queue.length; k++) {
    const id = queue[k]!;
    if (id === to) {
      const path: Id[] = [];
      for (let at: Id | null = id; at !== null; at = back.get(at)!) path.push(at);
      return path.reverse();
    }
    for (const n of next(id)) {
      if (back.has(n)) continue;
      back.set(n, id);
      queue.push(n);
    }
  }
  return null;
}

/**
 * `t` moved by `work` working minutes. A start (a working minute) stays a start and an end stays an end, so moving
 * every date of a project by the same work keeps each task's duration and the work between linked tasks.
 */
export function shiftWork(calendar: WorkCalendar, t: Minute, work: number): Minute {
  const moved = calendar.add(t, work);
  return calendar.isWorking(t) ? calendar.next(moved) : calendar.previous(moved);
}

/** Where a dragged row lands relative to the row under the pointer. `into`: first child of that row. */
export type RowPlace = 'before' | 'after' | 'into';

/**
 * The index in `ids` with `moved` taken out that puts `moved` right before or after `target`, or before the first
 * child of `target`. Tree rows list siblings in store order, so this is the row's place among its new siblings.
 */
export function dropIndex(ids: readonly Id[], moved: Id, target: Id, place: RowPlace, parentOf: (id: Id) => Id | undefined): number {
  const rest = ids.filter((id) => id !== moved);
  if (place === 'into') {
    const first = rest.findIndex((id) => parentOf(id) === target);
    if (first >= 0) return first;
    return rest.indexOf(target) + 1;
  }
  return rest.indexOf(target) + (place === 'after' ? 1 : 0);
}

/** `id` is `root` or below it. */
export function isWithin(parentOf: (id: Id) => Id | undefined, id: Id | undefined, root: Id): boolean {
  const seen = new Set<Id>();
  for (let at = id; at !== undefined && !seen.has(at); at = parentOf(at)) {
    if (at === root) return true;
    seen.add(at);
  }
  return false;
}
