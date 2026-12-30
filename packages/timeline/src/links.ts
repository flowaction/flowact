import { indexIntervals, itemStart, type Axis, type IndexRange } from '@flowact/virtual';
import type { Minute } from '@flowact/scheduling';
import { ltrX, mirrorX, type TimeScale } from './scale.ts';

/** Finish-to-start, start-to-start, finish-to-finish, start-to-finish. */
export type LinkType = 'FS' | 'SS' | 'FF' | 'SF';

export interface Link<Id, ItemId> {
  readonly id: Id;
  readonly source: ItemId;
  readonly target: ItemId;
  readonly type: LinkType;
}

/** Links indexed by the row span between their endpoints. Rebuild when rows or links change. */
export interface LinkIndex<L> {
  readonly size: number;
  /** Links whose endpoint row span meets `rows`, including links that only pass through it. */
  query(rows: IndexRange): readonly L[];
}

/** `rowOf` returns -1 for an item without a visible row; its links drop out. */
export function indexLinks<L extends Link<unknown, unknown>>(links: Iterable<L>, rowOf: (item: L['source']) => number): LinkIndex<L> {
  const spans: { id: L; lo: number; hi: number }[] = [];
  for (const link of links) {
    const a = rowOf(link.source);
    const b = rowOf(link.target);
    if (a < 0 || b < 0) continue;
    spans.push({ id: link, lo: Math.min(a, b), hi: Math.max(a, b) });
  }
  return indexIntervals(spans);
}

/** One endpoint bar: its pixel span and its row band. */
export interface LinkEnd {
  readonly x: number;
  readonly width: number;
  readonly rowTop: number;
  readonly rowHeight: number;
  /** The anchor height, when the bar is not at its row band's middle. */
  readonly y?: number;
}

/** Horizontal stub out of and into a bar. */
export const LINK_STUB_PX = 10;

/** Least distance between the vertical runs of links that leave or enter different bar ends (`spreadRuns`). */
export const LINK_SEP_PX = 8;

/**
 * Orthogonal route as flat `x0, y0, x1, y1, ...`, from the source anchor to the target anchor at the
 * bars' row middles (or `y`). Anchors by type: FS end to start, SS start to start, FF end to end, SF start
 * to end. A link leaves its anchor outward by a stub and enters the target from the outside of its
 * anchor. When the target anchor lies behind the source stub, the route turns at the source row's
 * edge and runs back along the gap between rows.
 *
 * With `gaps`, for rows that hold more than one bar, only the stubs run along row middles: every
 * longer horizontal run lies on the target row's edge that faces the source, so no run passes
 * through another bar of the source or target row. A forward FS link between bars of one row that
 * are at most two stubs apart is one straight segment.
 */
export function routeLink(type: LinkType, from: LinkEnd, to: LinkEnd, stub = LINK_STUB_PX, gaps = false): number[] {
  const fromEnd = type === 'FS' || type === 'FF';
  const toEnd = type === 'FF' || type === 'SF';
  const sx = fromEnd ? from.x + from.width : from.x;
  const tx = toEnd ? to.x + to.width : to.x;
  const sy = from.y ?? from.rowTop + from.rowHeight / 2;
  const ty = to.y ?? to.rowTop + to.rowHeight / 2;
  const out = fromEnd ? 1 : -1;
  const into = toEnd ? 1 : -1;
  const s1 = sx + out * stub;
  const t1 = tx + into * stub;
  if (gaps) {
    if (sy === ty && out !== into && (tx - sx) * out > 0 && (tx - sx) * out <= 2 * stub) return [sx, sy, tx, ty];
    if (s1 === t1) return [sx, sy, s1, sy, s1, ty, tx, ty];
    const gy = ty > sy ? to.rowTop : to.rowTop + to.rowHeight;
    return [sx, sy, s1, sy, s1, gy, t1, gy, t1, ty, tx, ty];
  }
  if (out === into) {
    const m = out > 0 ? Math.max(s1, t1) : Math.min(s1, t1);
    return [sx, sy, m, sy, m, ty, tx, ty];
  }
  // Opposite sides: one vertical run works when the target approach point is ahead of the stub.
  if ((t1 - s1) * out >= 0) return [sx, sy, s1, sy, s1, ty, tx, ty];
  const gy = ty >= sy ? from.rowTop + from.rowHeight : from.rowTop;
  return [sx, sy, s1, sy, s1, gy, t1, gy, t1, ty, tx, ty];
}

/**
 * Moves apart, in place, the vertical runs of `routes` (from `routeLink`) that hang on different
 * bar ends, overlap in y (or end within `sep` of each other) and lie closer than `sep`. Runs that hang on one end (a fan out of one
 * anchor or into one anchor) move together as one trunk. A run hangs on the source when it follows
 * the first stub, else on the target when the last stub follows it. It moves away from that end by
 * whole `sep` steps, at most three, while the other segment beside it keeps its direction (and a
 * full stub when that is the route's first or last segment); a run with no room stays. Routes are
 * taken in order, so the same routes in the same order always give the same result. Spread all the routes of a
 * chart at once: a run's place depends on the other routes given, so spreading only the links in view would move
 * runs as links scroll in and out.
 */
export function spreadRuns(routes: readonly number[][], sep = LINK_SEP_PX, stub = LINK_STUB_PX): void {
  type Run = { p: number[]; k: number; y0: number; y1: number; o: number; room: number };
  type Trunk = { x: number; dir: number; runs: Run[]; side: number; ax: number; ay: number };
  // Trunks by their x, each list in the order made: taken by x, a tie in that order.
  const trunks = new Map<number, Trunk[]>();
  // Trunks by the end they hang on, keyed by a number made of its x and y (a string key of floats costs more to build
  // than the route); a list holds the few ends that share a key.
  const byEnd = new Map<number, Trunk[]>();
  for (const p of routes) {
    const n = p.length;
    for (let k = 2; k + 4 < n; k += 2) {
      if (p[k] !== p[k + 2] || p[k + 1] === p[k + 3]) continue;
      const fromSource = k === 2;
      if (!fromSource && k + 4 !== n - 2) continue;
      // `o` is the far end of the segment on the other side of the run; moving toward it shortens that segment.
      const side = fromSource ? 0 : 1;
      const ax = fromSource ? p[0]! : p[n - 2]!;
      const ay = fromSource ? p[1]! : p[n - 1]!;
      const o = fromSource ? p[k + 4]! : p[k - 2]!;
      const room = fromSource && k + 4 === n - 2 ? stub : 1;
      const x = p[k]!;
      const dir = Math.sign(x - ax);
      if (dir === 0) continue;
      const run = { p, k, y0: Math.min(p[k + 1]!, p[k + 3]!), y1: Math.max(p[k + 1]!, p[k + 3]!), o, room };
      const key = ax + ay * 1e7;
      const same = byEnd.get(key);
      const t = same?.find((t) => t.x === x && t.side === side && t.ax === ax && t.ay === ay);
      if (t) t.runs.push(run);
      else {
        const trunk = { x, dir, runs: [run], side, ax, ay };
        if (same) same.push(trunk);
        else byEnd.set(key, [trunk]);
        const tie = trunks.get(x);
        if (tie) tie.push(trunk);
        else trunks.set(x, [trunk]);
      }
    }
  }
  // Placed runs in cells CELL_H high and `sep` wide, each run in every cell its y span meets, so a clash test reads the
  // cells around one run and not every run of the chart. Rows outside, columns inside: both small integer keys.
  const CELL_H = 256;
  const placed = new Map<number, Map<number, Run[]>>();
  // Runs that end within `sep` of each other in y count as overlapping: on one x they would read as one line.
  const clash = (runs: readonly Run[], x: number): boolean => {
    const c = Math.floor(x / sep);
    for (const r of runs) {
      for (let h = Math.floor((r.y0 - sep) / CELL_H), h1 = Math.floor((r.y1 + sep) / CELL_H); h <= h1; h++) {
        const row = placed.get(h);
        if (!row) continue;
        for (let k = c - 1; k <= c + 1; k++) {
          const cell = row.get(k);
          if (cell) for (const q of cell) if (Math.abs(q.p[q.k]! - x) < sep && q.y0 < r.y1 + sep && r.y0 < q.y1 + sep) return true;
        }
      }
    }
    return false;
  };
  // A typed sort of the x values: a compare function on 100,000 trunks costs more than the rest of the pass.
  for (const x0 of Float64Array.from(trunks.keys()).sort()) {
    for (const { dir, runs } of trunks.get(x0)!) {
      let x = x0;
      for (let step = 1; step <= 3 && clash(runs, x); step++) {
        const next = x0 + dir * sep * step;
        if (!runs.every((r) => Math.sign(r.o - r.p[r.k]!) !== dir || (r.o - next) * dir >= r.room)) break;
        x = next;
      }
      if (clash(runs, x)) x = x0;
      const c = Math.floor(x / sep);
      for (const r of runs) {
        r.p[r.k] = x;
        r.p[r.k + 2] = x;
        for (let h = Math.floor(r.y0 / CELL_H); h <= Math.floor(r.y1 / CELL_H); h++) {
          let row = placed.get(h);
          if (!row) placed.set(h, (row = new Map()));
          const cell = row.get(c);
          if (cell) cell.push(r);
          else row.set(c, [r]);
        }
      }
    }
  }
}

export interface RoutedLink<L> {
  readonly link: L;
  readonly points: readonly number[];
}

/** Item time and row, as the link layer needs it. */
export interface LinkItem {
  readonly start: Minute;
  readonly end: Minute;
  readonly row: number;
  /** Px the drawn mark reaches past its start and its end, as a milestone's diamond past its time. Links leave and enter there. Default 0. */
  readonly reach?: number;
}

/** The `ltr` bar end of `item` on `scale` and `rowAxis`. */
function endOf(item: LinkItem, scale: TimeScale, rowAxis: Axis): LinkEnd {
  const reach = item.reach ?? 0;
  const x = ltrX(scale, item.start) - reach;
  const rowTop = itemStart(rowAxis, item.row);
  return { x, width: ltrX(scale, item.end) + reach - x, rowTop, rowHeight: itemStart(rowAxis, item.row + 1) - rowTop };
}

/** `points`, an `ltr` route, mirrored in place on an `rtl` scale. */
function directRoute(points: number[], scale: TimeScale): number[] {
  if (scale.direction === 'rtl') for (let i = 0; i < points.length; i += 2) points[i] = mirrorX(scale, points[i]!);
  return points;
}

/**
 * Routes for the links touching `rows`. Cost follows the links in view, not the link count. In `rtl` the `ltr` route is
 * mirrored, so stubs leave a bar's end leftward. The runs are not spread: for that route the whole chart with
 * `routeLinks` and cut it by `index.query(rows)`.
 */
export function linksInView<L extends Link<unknown, unknown>>(
  index: LinkIndex<L>,
  rows: IndexRange,
  itemOf: (id: L['source']) => LinkItem | undefined,
  scale: TimeScale,
  rowAxis: Axis,
  stub = LINK_STUB_PX,
): RoutedLink<L>[] {
  const out: RoutedLink<L>[] = [];
  for (const link of index.query(rows)) {
    const a = itemOf(link.source);
    const b = itemOf(link.target);
    if (a && b) out.push({ link, points: directRoute(routeLink(link.type, endOf(a, scale, rowAxis), endOf(b, scale, rowAxis), stub), scale) });
  }
  return out;
}

/**
 * The route of every link of `links` with both ends, as `linksInView` routes it, with `spreadRuns` applied over all of
 * them in the order given. A route then does not depend on which rows a view or a printed page shows: route the chart
 * once (again when links, items, rows or the scale change) and cut it per view or page by `LinkIndex.query`. Two scales
 * of one zoom give the same routes moved by their origin difference. Cost follows the link count.
 */
export function routeLinks<L extends Link<unknown, unknown>>(
  links: Iterable<L>,
  itemOf: (id: L['source']) => LinkItem | undefined,
  scale: TimeScale,
  rowAxis: Axis,
  stub = LINK_STUB_PX,
): Map<L, number[]> {
  const out = new Map<L, number[]>();
  // An item ends many links; its end is worked out once.
  const ends = new Map<L['source'], LinkEnd | null>();
  const end = (id: L['source']): LinkEnd | null => {
    let e = ends.get(id);
    if (e === undefined) {
      const item = itemOf(id);
      ends.set(id, (e = item ? endOf(item, scale, rowAxis) : null));
    }
    return e;
  };
  for (const link of links) {
    const a = end(link.source);
    const b = a && end(link.target);
    if (b) out.set(link, routeLink(link.type, a, b, stub));
  }
  spreadRuns([...out.values()], LINK_SEP_PX, stub);
  for (const points of out.values()) directRoute(points, scale);
  return out;
}
