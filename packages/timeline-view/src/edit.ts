import type { Id } from '@flowact/data';
import type { Minute, WorkCalendar } from '@flowact/scheduling';
import { readBound, writeBound } from '@flowact/time';
import { unitStart, type ItemDragMode, type ItemGrab, type ItemPreview, type UnitStep } from '@flowact/timeline';
import type { Item, ItemTimes, TimelineFields } from './layout.ts';

const MINUTE = 60_000;
const DAY_MINUTES = 1440;

/** The new times of a dragged item, in wall minutes. `end` is exclusive. */
export interface Span {
  readonly start: Minute;
  readonly end: Minute;
}

/**
 * The `dragStep` grab of `item` dragged by `mode` under `snap`. A whole-day snap grabs at the start's midnight, so the
 * snapped edge moves by whole days and the item keeps its time of day; a resize there drags like a move,
 * and `dropSpan` puts its delta on the dragged edge. A drag `aligned` to working time grabs the item itself.
 */
export function itemGrab(item: Item<unknown>, mode: ItemDragMode, snap: UnitStep, aligned = false): ItemGrab<Id> {
  const { start, end } = item.times;
  if (snap.unit !== 'day' || aligned) return { mode, id: item.id, start, end, row: item.lane };
  const at = (Math.floor(start / DAY_MINUTES) * DAY_MINUTES) as Minute;
  return { mode: 'move', id: item.id, start: at, end: (at + end - start) as Minute, row: item.lane };
}

/**
 * The times a drag of `t` by `mode` proposes at `dragStep` preview `p` of `grab` (from `itemGrab`). A move keeps the
 * length. A resize changes the dragged edge only and leaves at least one snap step: under a whole-day
 * snap at least a day, the end keeping its time of day; an item already shorter does not shrink. A drag `aligned` to
 * working time takes the preview's working times, and a resize that would leave no length keeps the edge.
 */
export function dropSpan(t: ItemTimes, mode: ItemDragMode, snap: UnitStep, grab: ItemGrab<Id>, p: ItemPreview, aligned = false): Span {
  if (aligned) {
    if (mode === 'resize-end') return { start: t.start, end: p.end > t.start ? p.end : t.end };
    if (mode === 'resize-start') return { start: p.start < t.end ? p.start : t.start, end: t.end };
    return { start: p.start, end: p.end };
  }
  if (snap.unit === 'day') {
    const d = p.start - grab.start;
    if (mode === 'move') return { start: (t.start + d) as Minute, end: (t.end + d) as Minute };
    const shrink = Math.max(0, Math.floor((t.end - t.start) / DAY_MINUTES) - 1) * DAY_MINUTES;
    if (mode === 'resize-end') return { start: t.start, end: Math.max(t.end + d, t.end - shrink) as Minute };
    return { start: Math.min(t.start + d, t.start + shrink) as Minute, end: t.end };
  }
  const step = snap.step ?? 1;
  if (mode === 'resize-end') return { start: t.start, end: Math.max(p.end, t.start + step) as Minute };
  if (mode === 'resize-start') return { start: Math.min(p.start, t.end - step) as Minute, end: t.end };
  return { start: p.start, end: p.end };
}

/**
 * `span` moved one snap step left (`dir` -1) or right, or only its `edge` (keyboard move). A day under a whole-day
 * snap. Undefined when a one-edge step would leave less than one step between start and end.
 */
export function stepSpan(span: Span, snap: UnitStep, dir: 1 | -1, edge: 'both' | 'start' | 'end'): Span | undefined {
  const step = snap.unit === 'day' ? DAY_MINUTES : (snap.step ?? 1);
  const start = (span.start + dir * step) as Minute;
  const end = (span.end + dir * step) as Minute;
  if (edge === 'both') return { start, end };
  if (edge === 'end') return dir < 0 && end < span.start + step ? undefined : { start: span.start, end };
  return dir > 0 && start > span.end - step ? undefined : { start, end: span.end };
}

/**
 * The times a record with none gets when dropped at minute `at`: it starts at the `snap` cell `at` is in,
 * so under day cells on the day under the pointer. With an end field it lasts `defaultDuration` wall minutes,
 * without one it is one value, a day when the start field holds dates only. Aligned to `calendar` as a drag is under
 * `hideNonWorking`: the start goes forward to working time and the end back to the working end before it.
 */
export function undatedTimes<R>(fields: TimelineFields<R>, at: Minute, snap: UnitStep, defaultDuration: number, calendar?: WorkCalendar): ItemTimes {
  const cell = unitStart(snap, at);
  const start = calendar ? calendar.next(cell) : cell;
  const dateOnly = fields.start.dateOnly === true;
  if (!fields.end) return { start, end: (start + (dateOnly ? DAY_MINUTES : 0)) as Minute, shape: 'point', dateOnly };
  const end = (start + defaultDuration) as Minute;
  return { start, end: calendar && defaultDuration > 0 ? calendar.previous(end) : end, shape: defaultDuration > 0 ? 'bar' : 'milestone', dateOnly };
}

/**
 * `record` with its time fields emptied, read in `zone`: the record for one that holds no time already, and undefined
 * when a field kept a value, which is how a field that cannot be emptied says so. A field that throws says the same:
 * the error is the caller's to turn into a refusal.
 */
export function clearTimes<R>(fields: TimelineFields<R>, zone: string, record: R): R | undefined {
  const held = (r: R): boolean => fields.start.read(r, zone) != null || (fields.end ? fields.end.read(r, zone) != null : false);
  if (!held(record)) return record;
  let out = fields.start.write(record, null, zone);
  if (fields.end) out = fields.end.write(out, null, zone);
  return held(out) ? undefined : out;
}

/**
 * `record` with its time fields set to `span`, read in `zone`: each field it has that `span` changes, in that field's
 * notation (a date-only value stays date-only). A record whose end reads before its start is drawn as its start, so only
 * the start is written. A record with no times gets each mapped field, which are all empty, in the field's notation.
 * The record itself when nothing changes.
 */
export function writeSpan<R>(fields: TimelineFields<R>, zone: string, record: R, span: Span): R {
  const inclusive = fields.endInclusive !== false;
  const s = fields.start.read(record, zone) ?? undefined;
  const x = fields.end?.read(record, zone) ?? undefined;
  if (!s && !x) {
    const out = fields.start.write(record, writeBound(undefined, span.start * MINUTE, false, fields.start.dateOnly)!, zone);
    return fields.end ? fields.end.write(out, writeBound(undefined, span.end * MINUTE, inclusive, fields.end.dateOnly)!, zone) : out;
  }
  let out = record;
  if (s) {
    const v = writeBound(s, span.start * MINUTE, false);
    if (v) out = fields.start.write(out, v, zone);
  }
  if (fields.end && x && !(s && readBound(x, inclusive) < s.wall)) {
    // Compared with the end as the record reads after the start write: an end kept as a length has moved with it.
    const now = out === record ? x : (fields.end.read(out, zone) ?? undefined);
    const v = writeBound(now, span.end * MINUTE, inclusive);
    if (v) out = fields.end.write(out, v, zone);
  }
  return out;
}
