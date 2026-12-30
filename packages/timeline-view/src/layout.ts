import type { FieldOf, Id, RecordField, RowSource } from '@flowact/data';
import type { Minute, Predecessor } from '@flowact/scheduling';
import { readBound, type TimeField, type TimeValue } from '@flowact/time';
import { LINK_SEP_PX, LINK_STUB_PX, packLanes, routeLink, spreadRuns, type Direction, type LaneField, type LinkEnd, type LinkType } from '@flowact/timeline';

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

/** A link into `target` from its predecessor `source`. Its id is `${target}:${index}`, as in Gantt. */
export interface ItemLink {
  readonly id: string;
  readonly source: Id;
  readonly target: Id;
  readonly type: LinkType;
}

/** The links of every record of `records` whose predecessor is a record of `records`. */
export function readLinks<R>(records: RowSource<R>, predecessors: NonNullable<TimelineFields<R>['predecessors']>): ItemLink[] {
  const out: ItemLink[] = [];
  for (const target of records.ids()) {
    const r = records.get(target);
    if (r === undefined) continue;
    const preds = typeof predecessors === 'function' ? predecessors(r) : typeof predecessors === 'object' ? predecessors.read(r) : (r![predecessors] as readonly Predecessor[] | undefined);
    preds?.forEach((p, i) => {
      if (records.get(p.source) !== undefined) out.push({ id: `${String(target)}:${i}`, source: p.source, target, type: p.type ?? 'FS' });
    });
  }
  return out;
}

/** A link's route as flat `x0, y0, x1, y1, ...` in the lane area, x 0 at the range start, and its bounding box. */
export interface LinkLine {
  readonly id: string;
  readonly points: readonly number[];
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** Least space between a box edge and a link run moved off it (`clearRun`). */
const RUN_PAD = 3;
/** Most steps a run moved off boxes takes; a route that needs more stays as routed (`clearRun`). */
const MAX_STEPS = 2;

interface Box {
  readonly x0: number;
  readonly x1: number;
}

/** A lane row's band, from the middle of the gap above to the middle of the gap below, and its boxes: sorted, merged. */
interface Band {
  readonly y0: number;
  readonly y1: number;
  boxes: Box[];
}

type Run = { readonly x: number; readonly y0: number; readonly y1: number };

/** The first index of `list` where `after` holds, or `list.length`; `after` turns true once and stays. */
function firstWhere<T>(list: readonly T[], after: (v: T) => boolean): number {
  let [lo, hi] = [0, list.length];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (after(list[mid]!)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** `boxes` sorted by x, overlapping ones merged, so their ends are sorted too. */
function merged(boxes: readonly Box[]): Box[] {
  const out: Box[] = [];
  for (const q of [...boxes].sort((p, q) => p.x0 - q.x0)) {
    const last = out.at(-1);
    if (last && q.x0 <= last.x1) out[out.length - 1] = { x0: last.x0, x1: Math.max(last.x1, q.x1) };
    else out.push(q);
  }
  return out;
}

/** Whether `c` is less than `RUN_PAD` from a box of `boxes` (sorted, merged). */
function inside(boxes: readonly Box[], c: number): boolean {
  const q = boxes[firstWhere(boxes, (q) => q.x1 + RUN_PAD > c)];
  return q !== undefined && q.x0 - RUN_PAD < c;
}

/** The boxes of `boxes` (sorted, merged) that bound the gaps meeting `l`..`r`: the last one before `l` on. */
function near(boxes: readonly Box[], l: number, r: number): Box[] {
  const i = Math.max(0, firstWhere(boxes, (q) => q.x1 > l) - 1);
  return boxes.slice(i, firstWhere(boxes, (q) => q.x0 > r) + 1);
}

/** `points` without repeated points and without middle points of straight runs. */
function simplify(points: readonly number[]): number[] {
  const out: number[] = [];
  for (let k = 0; k < points.length; k += 2) {
    const x = points[k]!;
    const y = points[k + 1]!;
    const n = out.length;
    if (n >= 2 && out[n - 2] === x && out[n - 1] === y) continue;
    if (n >= 4 && ((out[n - 4] === out[n - 2] && out[n - 2] === x) || (out[n - 3] === out[n - 1] && out[n - 1] === y))) out.length = n - 2;
    out.push(x, y);
  }
  return out;
}

/** The vertical segments of `points`. */
function verticals(points: readonly number[]): Run[] {
  const out: Run[] = [];
  for (let k = 0; k + 3 < points.length; k += 2) if (points[k] === points[k + 2]) out.push({ x: points[k]!, y0: Math.min(points[k + 1]!, points[k + 3]!), y1: Math.max(points[k + 1]!, points[k + 3]!) });
  return out;
}

/** Height of a cell of `runIndex`. */
const CELL_H = 256;

/** The vertical runs of routes by owner, in cells `LINK_SEP_PX` wide and `CELL_H` high, for a clash test near one x. */
function runIndex() {
  type Entry = Run & { readonly owner: number; dead: boolean };
  const cells = new Map<number, Map<number, Entry[]>>();
  const byOwner = new Map<number, Entry[]>();
  return {
    set(owner: number, points: readonly number[]): void {
      for (const e of byOwner.get(owner) ?? []) e.dead = true;
      const mine = verticals(points).map((r): Entry => ({ ...r, owner, dead: false }));
      byOwner.set(owner, mine);
      for (const e of mine) {
        const cx = Math.floor(e.x / LINK_SEP_PX);
        let column = cells.get(cx);
        if (!column) cells.set(cx, (column = new Map()));
        for (let h = Math.floor(e.y0 / CELL_H); h <= Math.floor(e.y1 / CELL_H); h++) {
          const cell = column.get(h);
          if (cell) cell.push(e);
          else column.set(h, [e]);
        }
      }
    },
    /** Whether a run of another owner lies less than `LINK_SEP_PX` from `c` over `y0`..`y1` (with `LINK_SEP_PX` beside). */
    clash(owner: number, c: number, y0: number, y1: number): boolean {
      const cx = Math.floor(c / LINK_SEP_PX);
      for (let k = cx - 1; k <= cx + 1; k++) {
        const column = cells.get(k);
        if (!column) continue;
        for (let h = Math.floor((y0 - LINK_SEP_PX) / CELL_H); h <= Math.floor((y1 + LINK_SEP_PX) / CELL_H); h++) {
          if (column.get(h)?.some((q) => !q.dead && q.owner !== owner && Math.abs(q.x - c) < LINK_SEP_PX && q.y0 < y1 + LINK_SEP_PX && y0 < q.y1 + LINK_SEP_PX)) return true;
        }
      }
      return false;
    },
  };
}

/**
 * `points`, a `routeLink` `gaps` route from `a` to `b` in other rows, with its run across the rows between kept off the
 * boxes of `bands` (in y order). That run leaves the source stub at the source row's edge facing the target and reaches
 * the target row's edge facing the source; a box lies on it when the run is less than `RUN_PAD` from the box. Then,
 * inside the link's own x span (its stub run to its target approach, so the route grows no longer):
 * - one column free over every row between, nearest the stub: the route runs along the source row's edge to it,
 *   crosses, and runs along the target row's edge to its approach;
 * - else, at most `MAX_STEPS` steps toward the target approach: in each row between, the run stays at its x when that
 *   is free, else moves along the gap above the row to the next free x toward the approach.
 * A moved run keeps a stub from the box edges beside it (the middle of a narrower gap) and `LINK_SEP_PX` from other
 * runs, as `clash` tells. With neither the route stays.
 */
function clearRun(points: number[], a: LinkEnd, b: LinkEnd, bands: readonly Band[], clash: (c: number, y0: number, y1: number) => boolean): number[] {
  const n = points.length;
  if (n < 8 || points[2] !== points[4] || a.rowTop === b.rowTop) return points;
  const [sx, sy, x] = points as [number, number, number];
  const [t1, ty, tx] = [points[n - 4]!, points[n - 1]!, points[n - 2]!];
  const down = ty > sy;
  const gs = down ? a.rowTop + a.rowHeight : a.rowTop;
  const gt = down ? b.rowTop : b.rowTop + b.rowHeight;
  const lo = Math.min(gs, gt);
  const hi = Math.max(gs, gt);
  // The rows between, from the source side.
  const rows: Band[] = [];
  for (let i = firstWhere(bands, (r) => r.y0 >= lo - 1); i < bands.length && bands[i]!.y1 <= hi + 1; i++) rows.push(bands[i]!);
  if (!rows.some((r) => inside(r.boxes, x))) return points;
  if (!down) rows.reverse();
  const [l, r] = [Math.min(x, t1), Math.max(x, t1)];
  /**
   * For each gap between `boxes` (sorted) inside the span, toward `dir` from `c` (both ways at 0), the free x nearest
   * `c`, off other runs over `y0`..`y1`. In a gap a run keeps a stub from both box edges, or takes the middle of a
   * narrower gap.
   */
  const spots = (boxes: readonly Box[], c: number, dir: number, y0: number, y1: number): number[] => {
    const gaps: [number, number][] = [];
    let at = -Infinity;
    for (const q of boxes) {
      if (q.x0 - at >= 2 * RUN_PAD) gaps.push([at, q.x0]);
      at = Math.max(at, q.x1);
    }
    gaps.push([at, Infinity]);
    const out: number[] = [];
    for (const [g0, g1] of gaps) {
      const pad = Math.min(LINK_STUB_PX, (g1 - g0) / 2);
      const [f0, f1] = [Math.max(g0 + pad, l), Math.min(g1 - pad, r)];
      if (f0 > f1) continue;
      const c0 = Math.min(Math.max(c, f0), f1);
      for (let step = 0; step <= 6; step++) {
        const v = [c0 + step * LINK_SEP_PX, c0 - step * LINK_SEP_PX].find((v) => v >= f0 && v <= f1 && (v - c) * dir >= 0 && !clash(v, y0, y1));
        if (v === undefined) continue;
        out.push(v);
        break;
      }
    }
    return out;
  };
  const nearest = (xs: readonly number[], c: number): number | undefined => xs.reduce<number | undefined>((m, v) => (m === undefined || Math.abs(v - c) < Math.abs(m - c) ? v : m), undefined);
  // One column free over every row between, nearest the stub run.
  const across = rows.flatMap((row) => near(row.boxes, l, r)).sort((p, q) => p.x0 - q.x0);
  const col = nearest(spots(across, x, 0, lo, hi), x);
  if (col !== undefined) return simplify([sx, sy, x, sy, x, gs, col, gs, col, gt, t1, gt, t1, ty, tx, ty]);
  // Steps toward the target approach. A run stays at its x while that is free; where a row blocks it, it steps along
  // the gap above that row to the free x that stays free for the most rows (the fewest steps), nearest on a tie.
  const dir = Math.sign(t1 - x);
  if (!dir) return points;
  const entry = (k: number): number => (k === 0 ? gs : k === rows.length ? gt : down ? rows[k]!.y0 : rows[k]!.y1);
  const free = (v: number, k: number): boolean => !inside(rows[k]!.boxes, v) && !clash(v, Math.min(entry(k), entry(k + 1)), Math.max(entry(k), entry(k + 1)));
  const reach = (v: number, k: number): number => {
    let j = k;
    while (j < rows.length && free(v, j)) j++;
    return j;
  };
  const out = [sx, sy, x, sy, x, gs];
  let c = x;
  let steps = 0;
  for (let k = 0; k < rows.length; ) {
    if (!free(c, k)) {
      const y0 = Math.min(entry(k), entry(k + 1));
      const y1 = Math.max(entry(k), entry(k + 1));
      const best = spots(near(rows[k]!.boxes, l, r), c, dir, y0, y1).reduce<{ v: number; j: number } | undefined>((m, v) => {
        const j = reach(v, k);
        return !m || j > m.j || (j === m.j && Math.abs(v - c) < Math.abs(m.v - c)) ? { v, j } : m;
      }, undefined);
      if (!best || ++steps > MAX_STEPS) return points;
      c = best.v;
      out.push(c, entry(k));
    }
    k = reach(c, k);
    out.push(c, entry(k));
  }
  out.push(t1, gt, t1, ty, tx, ty);
  return simplify(out);
}

/**
 * The line of each link between the first drawn box of its source and of its target, in lane order, routed with
 * `routeLink` `gaps` (a lane row holds many boxes, so longer runs keep to the gaps between rows) and `spreadRuns`, then
 * with each run across rows kept off the boxes there when the link's x span leaves room (`clearRun`). A link with an
 * end that has no box (undated, out of the range, under a "+K") has none. `laneTop` is a lane's top in the lane area.
 * `rtlWidth`, the range width of lanes placed `rtl`, mirrors the `ltr` route, as `@flowact/timeline` `linksInView`
 * does.
 */
export function linkLines<R>(links: readonly ItemLink[], lanes: readonly LaneLayout<R>[], laneTop: (lane: number) => number, size: LaneSize, rtlWidth?: number): LinkLine[] {
  const ends = new Map<Id, LinkEnd>();
  const bands: Band[] = [];
  const ltr = (p: { readonly x: number; readonly width: number }): number => (rtlWidth === undefined ? p.x : rtlWidth - p.x - p.width);
  // A row band reaches to the middle of the gap above and below the box; for a lane's first and last row that is the
  // lane's border line, so a run along it lies on the line and not 2px beside it.
  lanes.forEach((lane, i) => {
    const top = laneTop(i);
    const laneBands = Array.from({ length: lane.rows }, (_, row): Band => {
      const boxTop = top + size.padding / 2 + row * (size.itemHeight + size.gap);
      const y0 = row > 0 ? boxTop - size.gap / 2 : i > 0 ? top - 0.5 : boxTop - size.padding / 4;
      const y1 = row < lane.rows - 1 ? boxTop + size.itemHeight + size.gap / 2 : top + lane.height + 0.5;
      return { y0, y1, boxes: [] };
    });
    bands.push(...laneBands);
    for (const m of lane.more) laneBands.at(-1)?.boxes.push({ x0: ltr(m), x1: ltr(m) + m.width });
    for (const p of lane.items) {
      const band = laneBands[p.row]!;
      band.boxes.push({ x0: ltr(p), x1: ltr(p) + p.width });
      if (!ends.has(p.item.id)) ends.set(p.item.id, { x: ltr(p), width: p.width, rowTop: band.y0, rowHeight: band.y1 - band.y0, y: top + p.top + size.itemHeight / 2 });
    }
  });
  const routed: { id: string; points: number[]; a: LinkEnd; b: LinkEnd }[] = [];
  for (const link of links) {
    const a = ends.get(link.source);
    const b = ends.get(link.target);
    if (a && b) routed.push({ id: link.id, points: routeLink(link.type, a, b, undefined, true), a, b });
  }
  spreadRuns(routed.map((l) => l.points));
  for (const band of bands) band.boxes = merged(band.boxes);
  let runs: ReturnType<typeof runIndex> | undefined;
  routed.forEach((l, i) => {
    const before = l.points;
    l.points = clearRun(before, l.a, l.b, bands, (c, y0, y1) => {
      if (!runs) {
        runs = runIndex();
        routed.forEach((o, j) => runs!.set(j, o.points));
      }
      return runs.clash(i, c, y0, y1);
    });
    if (l.points !== before) runs?.set(i, l.points);
  });
  const out: LinkLine[] = [];
  for (const { id, points } of routed) {
    if (rtlWidth !== undefined) for (let k = 0; k < points.length; k += 2) points[k] = rtlWidth - points[k]!;
    const xs = points.filter((_, k) => k % 2 === 0);
    const ys = points.filter((_, k) => k % 2 === 1);
    out.push({ id, points, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) });
  }
  return out;
}
