import type { FieldOf, RecordField } from '@flowact/data';
import { readField, writeField, type Assignment, type AssignmentField } from '@flowact/scheduling';

/** The lanes a record sits in, such as the resources a task is assigned to, and how it moves between them. `null` is the "none" lane. */
export interface LaneField<R, K> {
  read(record: R): readonly K[];
  /** `record` moved from lane `from` to lane `to`, or undefined when it cannot go there. Returns a copy and leaves `record` as is. */
  move?(record: R, from: K | null, to: K | null): R | undefined;
}

/**
 * Lanes of the resources a record is assigned to, each once. A move replaces `from` with `to` and keeps its units; from
 * none adds `to`, to none removes `from`. Undefined when `to` is already assigned, `from` is not, or an added `to`
 * makes more than `field.max`.
 */
export function assignmentLanes<R>(field: AssignmentField<R>): LaneField<R, Assignment['resource']> {
  return {
    read: (record) => [...new Set(field.read(record).map((a) => a.resource))],
    move(record, from, to) {
      if (from === to) return record;
      const list = field.read(record);
      if (to !== null && list.some((a) => a.resource === to)) return undefined;
      if (from !== null && !list.some((a) => a.resource === from)) return undefined;
      const next = from === null ? [...list, { resource: to! }] : to === null ? list.filter((a) => a.resource !== from) : list.map((a) => (a.resource === from ? { ...a, resource: to } : a));
      // Only an added resource can pass `max`; a replace keeps the count, even of a record already over it.
      return from === null && field.max !== undefined && next.length > field.max ? undefined : field.write(record, next);
    },
  };
}

/**
 * The lane of a one-value field: the value, or none when empty. A move writes `to` only when `from` is the current
 * value; to none clears the field (a key is removed, a `RecordField` gets undefined). A field that clears with `null`
 * goes in as a `RecordField` that reads `null` as undefined and writes undefined as `null`.
 */
export function valueLanes<R, K>(field: FieldOf<R, K | undefined> | RecordField<R, K | undefined>): LaneField<R, K> {
  const read = (record: R): K | null => readField<R, K>(record, field) ?? null;
  return {
    read: (record) => {
      const k = read(record);
      return k === null ? [] : [k];
    },
    move(record, from, to) {
      if (read(record) !== from) return undefined;
      return from === to ? record : writeField<R, K>(record, field, to ?? undefined);
    },
  };
}

/**
 * Hierarchy lanes: the parent field's value is the lane. A move is `valueLanes`' move, refused when `to` is the record
 * itself or one of its descendants, compared by `id` so a changed copy is the same record. The walk up from `to` stops
 * at a key it has seen, so data that already has a cycle the record is not on still takes the move.
 */
export function parentLanes<R, K>(field: FieldOf<R, K | undefined> | RecordField<R, K | undefined>, records: { get(key: K): R | undefined }, id: (record: R) => K): LaneField<R, K> {
  const lanes = valueLanes(field);
  return {
    read: lanes.read,
    move(record, from, to) {
      const self = id(record);
      const seen = new Set<K>();
      for (let k: K | undefined = to ?? undefined; k !== undefined && !seen.has(k); ) {
        if (k === self) return undefined;
        seen.add(k);
        const up = records.get(k);
        k = up === undefined ? undefined : readField<R, K>(up, field);
      }
      return lanes.move!(record, from, to);
    },
  };
}

export interface Lanes {
  /** Lane of `items[i]`, aligned with the input. */
  readonly lane: readonly number[];
  /** Lanes used, 0 for no items. Equals the maximum number of items overlapping at one minute. */
  readonly count: number;
}

/**
 * Packs items of one row into lanes so no two items in a lane overlap. Spans are half-open, so
 * back-to-back items share a lane; a zero-length item occupies its own minute. Greedy by start into
 * the lowest free lane, which uses the fewest lanes (interval partitioning).
 */
export function packLanes<T>(items: readonly T[], start: (item: T) => number, end: (item: T) => number): Lanes {
  const spans = items.map((item, i) => ({ i, s: start(item), e: Math.max(end(item), start(item) + 1) }));
  // Longer first on equal starts, so a long item sits above the short ones that start with it.
  spans.sort((a, b) => a.s - b.s || b.e - a.e);
  const ends: number[] = [];
  const lane = new Array<number>(items.length);
  for (const { i, s, e } of spans) {
    // Limit: linear scan of lane ends, O(n x lanes); a heap of free lanes if a row ever holds hundreds of parallel lanes.
    let l = ends.findIndex((free) => free <= s);
    if (l < 0) l = ends.push(e) - 1;
    else ends[l] = e;
    lane[i] = l;
  }
  return { lane, count: ends.length };
}
