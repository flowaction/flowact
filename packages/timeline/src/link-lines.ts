import type { FieldOf, Id, RecordField, RowSource } from '@flowact/data';
import type { Predecessor } from '@flowact/scheduling';
import { LINK_SEP_PX, LINK_STUB_PX, routeLink, spreadRuns, type Link, type LinkEnd } from './links.ts';

/** Where a record's links are: a key, a `RecordField`, or a function, which only reads. */
export type PredecessorsField<R> = FieldOf<R, readonly Predecessor[] | undefined> | RecordField<R, readonly Predecessor[]> | ((r: R) => readonly Predecessor[] | undefined);

/** A link into `target` from its predecessor `source`. Its id is `${target}:${index}`, as in Gantt. */
export type ItemLink = Link<string, Id>;

/** The predecessors of record `r`. */
export const readPredecessors = <R>(r: R, field: PredecessorsField<R>): readonly Predecessor[] =>
  (typeof field === 'function' ? field(r) : typeof field === 'object' ? field.read(r) : (r![field as keyof R] as readonly Predecessor[] | undefined)) ?? [];

/** The links of every record of `records` whose predecessor is a record of `records`. */
export function readLinks<R>(records: RowSource<R>, field: PredecessorsField<R>): ItemLink[] {
  const out: ItemLink[] = [];
  for (const target of records.ids()) {
    const r = records.get(target);
    if (r === undefined) continue;
    readPredecessors(r, field).forEach((p, i) => {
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

/** One line of boxes: its band, from the middle of the gap above to the middle of the gap below, the height links meet a box at, and its boxes. */
export interface LinkRow {
  readonly y0: number;
  readonly y1: number;
  readonly y: number;
  readonly boxes: readonly { readonly x: number; readonly width: number }[];
}

/** The box a link ends at: its `LinkRow` by index, and its span. */
export interface LinkBox {
  readonly row: number;
  readonly x: number;
  readonly width: number;
}

/** Least space between a box edge and a link run moved off it (`clearRun`). */
const RUN_PAD = 3;
/** Most steps a run moved off boxes takes; a route that needs more stays as routed (`clearRun`). */
const MAX_STEPS = 2;

interface Box {
  readonly x0: number;
  readonly x1: number;
}

/** A `LinkRow` with its boxes sorted and merged. */
interface Band {
  readonly y0: number;
  readonly y1: number;
  readonly boxes: readonly Box[];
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
 * The line of each link between the box `boxOf` gives for its source and for its target, routed with `routeLink` `gaps`
 * (a row holds many boxes, so longer runs keep to the gaps between rows) and `spreadRuns`, then with each run across
 * rows kept off the boxes there when the link's x span leaves room (`clearRun`). A link with an end that has no box has
 * none. `rows` go down the page. `rtlWidth`, the width of rows placed `rtl`, mirrors the `ltr` route, as `linksInView`
 * does.
 */
export function linkLines<I>(links: readonly Link<string, I>[], rows: readonly LinkRow[], boxOf: (item: I, side: 'start' | 'end') => LinkBox | undefined, rtlWidth?: number): LinkLine[] {
  const ltr = (p: { readonly x: number; readonly width: number }): number => (rtlWidth === undefined ? p.x : rtlWidth - p.x - p.width);
  const endAt = (item: I, side: 'start' | 'end'): LinkEnd | undefined => {
    const box = boxOf(item, side);
    const row = box && rows[box.row];
    return row && { x: ltr(box), width: box.width, rowTop: row.y0, rowHeight: row.y1 - row.y0, y: row.y };
  };
  const routed: { id: string; points: number[]; a: LinkEnd; b: LinkEnd }[] = [];
  for (const link of links) {
    const a = endAt(link.source, link.type[0] === 'F' ? 'end' : 'start');
    const b = a && endAt(link.target, link.type[1] === 'F' ? 'end' : 'start');
    if (b) routed.push({ id: link.id, points: routeLink(link.type, a, b, undefined, true), a, b });
  }
  if (!routed.length) return [];
  spreadRuns(routed.map((l) => l.points));
  const bands = rows.map((r): Band => ({ y0: r.y0, y1: r.y1, boxes: merged(r.boxes.map((p) => ({ x0: ltr(p), x1: ltr(p) + p.width }))) }));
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

/** The middle of the longest segment of `points`, where a mark on a line has the most room. */
export function longestMiddle(points: readonly number[]): { x: number; y: number } {
  let [best, at] = [-1, 0];
  for (let k = 0; k + 3 < points.length; k += 2) {
    const length = Math.abs(points[k + 2]! - points[k]!) + Math.abs(points[k + 3]! - points[k + 1]!);
    if (length > best) [best, at] = [length, k];
  }
  return { x: (points[at]! + points[at + 2]!) / 2, y: (points[at + 1]! + points[at + 3]!) / 2 };
}
