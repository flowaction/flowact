import type { FieldOf, Id, RecordField, RowSource } from '@flowact/data';
import type { Minute, Predecessor } from '@flowact/scheduling';
import { readBound, type TimeField, type TimeValue } from '@flowact/time';
import { packLanes, type Direction, type LaneField } from '@flowact/timeline';
import { linkLines, type ItemLink, type LinkBox, type LinkLine, type LinkRow } from '@flowact/timeline/internal';

const DAY_MS = 86_400_000;
const toMinute = (wall: number): Minute => (wall / 60_000) as Minute;

export interface TimelineFields<R> {
  readonly start: TimeField<R>;
  /** Without it every item is one value at its start. */
  readonly end?: TimeField<R>;
  /** A date-only end is the last day the item covers. Default true, like Scheduler `EventFields.endInclusive`. */
  readonly endInclusive?: boolean;
  /**
   * Links into the record, read as Gantt `fields.predecessors` reads them: a key, a `RecordField`, or a function.
   * Drawn as lines only: no date follows a link, and nothing here writes them. A predecessor that is not in the
   * store is not drawn.
   */
  readonly predecessors?: FieldOf<R, readonly Predecessor[] | undefined> | RecordField<R, readonly Predecessor[]> | ((r: R) => readonly Predecessor[] | undefined);
}

/**
 * `bar`: a start and a later end. `milestone`: a start and an end at the same instant. `point`: one value only, a day
 * when date-only, else zero-length; a record whose end reads before its start is a point at its start.
 */
export type ItemShape = 'bar' | 'milestone' | 'point';

/** A record's times on the axis, in wall minutes. `end` is exclusive. */
export interface ItemTimes {
  readonly start: Minute;
  readonly end: Minute;
  readonly shape: ItemShape;
  readonly dateOnly: boolean;
}

/** Reads a record's times in `zone`, or undefined when neither field reads a value (the undated records). */
export function itemTimes<R>(fields: TimelineFields<R>, zone: string): (record: R) => ItemTimes | undefined {
  const inclusive = fields.endInclusive !== false;
  const point = (v: TimeValue, isEnd: boolean): ItemTimes => {
    const at = isEnd ? readBound(v, inclusive) : v.wall;
    const length = v.dateOnly ? DAY_MS : 0;
    return { start: toMinute(isEnd ? at - length : at), end: toMinute(isEnd ? at : at + length), shape: 'point', dateOnly: v.dateOnly };
  };
  return (record) => {
    const s = fields.start.read(record, zone) ?? undefined;
    const x = fields.end?.read(record, zone) ?? undefined;
    if (s && x) {
      const end = readBound(x, inclusive);
      if (end < s.wall) return point(s, false);
      return { start: toMinute(s.wall), end: toMinute(end), shape: end > s.wall ? 'bar' : 'milestone', dateOnly: s.dateOnly };
    }
    if (s) return point(s, false);
    return x && point(x, true);
  };
}

/** One record in one lane. Lane 0 is the "none" lane. */
export interface Item<R> {
  readonly id: Id;
  readonly record: R;
  readonly lane: number;
  readonly times: ItemTimes;
}

/**
 * The items of the dated records, in store order: one per lane of `field` found in `laneIndex`, or one in lane 0 when
 * none is (an empty value or unknown keys only).
 */
export function laneItems<R>(records: RowSource<R>, field: LaneField<R, Id>, laneIndex: ReadonlyMap<Id, number>, times: (record: R) => ItemTimes | undefined): Item<R>[] {
  const out: Item<R>[] = [];
  for (const id of records.ids()) {
    const record = records.get(id);
    const t = record === undefined ? undefined : times(record);
    if (t === undefined) continue;
    const lanes = new Set(field.read(record!).flatMap((k) => laneIndex.get(k) ?? []));
    for (const lane of lanes.size ? lanes : [0]) out.push({ id, record: record!, lane, times: t });
  }
  return out;
}

/**
 * The bands of `periods` in lane 0, in store order: each period whose start and end read, the end not before the
 * start. Read like an item's times, a date-only end the last day the period covers.
 */
export function bandItems<P>(periods: RowSource<P>, start: TimeField<P>, end: TimeField<P>, zone: string): Item<P>[] {
  const times = itemTimes({ start, end }, zone);
  const out: Item<P>[] = [];
  for (const id of periods.ids()) {
    const period = periods.get(id);
    const t = period === undefined ? undefined : times(period);
    if (t && t.shape !== 'point') out.push({ id, record: period!, lane: 0, times: t });
  }
  return out;
}

/**
 * `record` put in period `to` through `member`: moved from the one period of `drawn` it is in, or added
 * when it is in none. The record itself when it is already in `to`. Undefined when it is in two or more periods of
 * `drawn`, since a move would change one the user did not pick, or when `member` refuses.
 */
export function bandMove<R>(record: R, member: LaneField<R, Id>, drawn: ReadonlySet<Id>, to: Id): R | undefined {
  const keys = new Set(member.read(record));
  if (keys.has(to)) return record;
  const from = [...keys].filter((k) => drawn.has(k));
  return from.length > 1 ? undefined : member.move?.(record, from[0] ?? null, to);
}

/** The drawn span of `t` in px at `x`, at least `minWidth` wide. */
const span = (t: ItemTimes, x: (t: number) => number, minWidth: number): readonly [number, number] => {
  const s = x(t.start);
  return [s, Math.max(x(t.end), s + minWidth)];
};

/**
 * The row of each item in its lane, aligned with `items`: `packLanes` over the drawn spans of each lane, measured at
 * `x`, the axis position of a time, and never clipped, so a row depends on the data and `x` only.
 */
export function stackRows(items: readonly Item<unknown>[], x: (t: number) => number, minWidth: number): number[] {
  const byLane = new Map<number, number[]>();
  items.forEach((item, i) => {
    const list = byLane.get(item.lane);
    if (list) list.push(i);
    else byLane.set(item.lane, [i]);
  });
  const rows = new Array<number>(items.length);
  for (const list of byLane.values()) {
    const spans = list.map((i) => span(items[i]!.times, x, minWidth));
    const { lane } = packLanes(spans, (s) => s[0], (s) => s[1]);
    list.forEach((i, k) => (rows[i] = lane[k]!));
  }
  return rows;
}

/** Lane height inputs. `padding` is the top and bottom space together; rows start at half of it. */
export interface LaneSize {
  readonly itemHeight: number;
  readonly gap: number;
  readonly padding: number;
  readonly minHeight: number;
}

/** The view's lane size and narrowest drawn item. */
export const LANE_SIZE: LaneSize = { itemHeight: 20, gap: 4, padding: 8, minHeight: 28 };
export const MIN_ITEM_PX = 12;
/** Below this box width an item hides its name (it would show one letter and an ellipsis). */
export const NARROW_PX = 40;

export interface PlaceOptions {
  /** The shown range, in wall minutes. x 0 is its start. */
  readonly start: Minute;
  readonly end: Minute;
  /** The `ltr` x of a time, 0 at `start`. */
  x(t: number): number;
  readonly minWidth: number;
  /** Rows drawn per lane; items in higher rows go to "+K". */
  readonly maxStack: number;
  readonly size: LaneSize;
  /** `rtl`: each box and "+K" is its `ltr` box mirrored in the range width. Lists stay in time order. Default `ltr`. */
  readonly direction?: Direction;
}

export interface PlacedItem<R> {
  readonly item: Item<R>;
  readonly row: number;
  readonly x: number;
  readonly top: number;
  readonly width: number;
}

/** A "+K" button over items in rows past `maxStack` whose drawn boxes overlap. */
export interface MoreGroup<R> {
  readonly x: number;
  readonly top: number;
  readonly width: number;
  readonly items: readonly Item<R>[];
}

export interface LaneLayout<R> {
  /** Items in rows below `maxStack`, left to right. */
  readonly items: readonly PlacedItem<R>[];
  readonly more: readonly MoreGroup<R>[];
  /** Rows drawn: the item rows the shown range uses, capped at `maxStack`, and one "+K" row when there is one. */
  readonly rows: number;
  readonly height: number;
}

/** Whether `t` is in [start, end): it overlaps it, or is a zero-length item inside it. */
export const inRange = (t: Pick<ItemTimes, 'start' | 'end'>, start: number, end: number): boolean => t.start < end && (t.end > start || t.start >= start);

/** The `ltr` box of `t`: clipped to the range, then widened to `minWidth`. */
function ltrBox(t: Pick<ItemTimes, 'start' | 'end'>, o: PlaceOptions): { x: number; width: number } {
  const width = o.x(o.end);
  const left = Math.max(0, o.x(t.start));
  const w = Math.min(width, Math.max(Math.min(width, o.x(t.end)) - left, o.minWidth));
  return { x: Math.min(left, width - w), width: w };
}

/** `b`, an `ltr` box, in the direction of `o`. */
const directed = <B extends { readonly x: number; readonly width: number }>(b: B, o: PlaceOptions): B => (o.direction === 'rtl' ? { ...b, x: o.x(o.end) - b.x - b.width } : b);

/** The box `placeLanes` draws for times `t`, as for a drop box. */
export const itemBox = (t: Pick<ItemTimes, 'start' | 'end'>, o: PlaceOptions): { x: number; width: number } => directed(ltrBox(t, o), o);

/**
 * Lane `i` of `lanes` with the items of `items` in the shown range. A box is clipped to the range and then widened to
 * `minWidth`. Lane height counts only the rows the shown range uses.
 */
export function placeLanes<R>(items: readonly Item<R>[], rows: readonly number[], lanes: number, o: PlaceOptions): LaneLayout<R>[] {
  const { itemHeight, gap, padding, minHeight } = o.size;
  const top = (row: number): number => padding / 2 + row * (itemHeight + gap);
  const byLane = Array.from({ length: lanes }, () => ({ used: 0, items: [] as PlacedItem<R>[], over: [] as PlacedItem<R>[] }));
  items.forEach((item, i) => {
    const lane = byLane[item.lane];
    if (!lane || !inRange(item.times, o.start, o.end)) return;
    const row = rows[i]!;
    lane.used = Math.max(lane.used, row + 1);
    const placed = { item, row, top: top(row), ...ltrBox(item.times, o) };
    (row < o.maxStack ? lane.items : lane.over).push(placed);
  });
  return byLane.map(({ used, items, over }) => {
    items.sort((a, b) => a.x - b.x || a.row - b.row);
    over.sort((a, b) => a.x - b.x || b.width - a.width);
    const more: { x: number; top: number; width: number; items: Item<R>[] }[] = [];
    for (const p of over) {
      const last = more.at(-1);
      if (last && p.x < last.x + last.width) {
        last.width = Math.max(last.width, p.x + p.width - last.x);
        last.items.push(p.item);
      } else more.push({ x: p.x, top: top(o.maxStack), width: p.width, items: [p.item] });
    }
    const n = Math.min(used, o.maxStack) + (more.length ? 1 : 0);
    const height = n === 0 ? minHeight : Math.max(minHeight, n * itemHeight + (n - 1) * gap + padding);
    return { items: items.map((p) => directed(p, o)), more: more.map((m) => directed(m, o)), rows: n, height };
  });
}

/**
 * The line of each link between the first drawn box of its source and of its target, in lane order, as `linkLines` of
 * `@flowact/timeline` routes it. A link with an end that has no box (undated, out of the range, under a "+K") has
 * none. `laneTop` is a lane's top in the lane area. `rtlWidth` is the range width of lanes placed `rtl`.
 */
export function laneLinks<R>(links: readonly ItemLink[], lanes: readonly LaneLayout<R>[], laneTop: (lane: number) => number, size: LaneSize, rtlWidth?: number): LinkLine[] {
  const boxes = new Map<Id, LinkBox>();
  const rows: LinkRow[] = [];
  // A row band reaches to the middle of the gap above and below the box; for a lane's first and last row that is the
  // lane's border line, so a run along it lies on the line and not 2px beside it.
  lanes.forEach((lane, i) => {
    const top = laneTop(i);
    const first = rows.length;
    const held: LinkRow['boxes'][number][][] = Array.from({ length: lane.rows }, () => []);
    held.at(-1)?.push(...lane.more);
    for (const p of lane.items) {
      held[p.row]!.push(p);
      if (!boxes.has(p.item.id)) boxes.set(p.item.id, { row: first + p.row, x: p.x, width: p.width });
    }
    for (let row = 0; row < lane.rows; row++) {
      const boxTop = top + size.padding / 2 + row * (size.itemHeight + size.gap);
      const y0 = row > 0 ? boxTop - size.gap / 2 : i > 0 ? top - 0.5 : boxTop - size.padding / 4;
      const y1 = row < lane.rows - 1 ? boxTop + size.itemHeight + size.gap / 2 : top + lane.height + 0.5;
      rows.push({ y0, y1, y: boxTop + size.itemHeight / 2, boxes: held[row]! });
    }
  });
  return linkLines(links, rows, (id) => boxes.get(id), rtlWidth);
}
