/**
 * The hit index: which drawn point a pointer is on or near, read from the points' data boxes in 16 px grid
 * cells, never from the DOM, so it finds points on a canvas and points that sampling left out of the svg alike.
 */
import { mirrorBox, mirrorPath, type Box, type PathData, type SeriesPoints } from './draw.ts';
import type { Drawn, Prepared } from './layout.ts';
import type { At } from './points.ts';

/** A drawn series as the index reads it: its points and its kind's `hit` rule. */
export interface HitSeries {
  readonly points: SeriesPoints;
  /** `shape`: the point whose box, at least 1 px each way, or `shape` outline holds the pointer. `nearest`: the closest box center within `radius`. `x`: the closest center in x. */
  readonly hit: 'shape' | 'nearest' | 'x';
  /** px from a box center that a `nearest` point still answers to. Default the points' `radius`, else half the box's longer side, plus 8. */
  readonly radius?: number;
}

export interface HitIndex {
  /**
   * The point at px (`x`, `y`) of the drawn plot, mirrored as drawn: the topmost `shape` point holding it, else the
   * closest `nearest` point within its radius, else of each `x` series' point closest in x, the one closest in y. A tie
   * goes to the later series and the later point, which are drawn on top. Null when none answers.
   */
  find(x: number, y: number): At | null;
}

/** The hit grid's cell: 100,000 points found in 1 to 2 µs, 1,000,000 in 7 to 9 µs. */
const CELL = 16;
/** px past a point's own radius that still reach it. */
const NEAR = 8;
// Limit: a wider spread than 4096 cells a side shares the edge cells; finds stay right, only slower.
const MAX_CELLS = 4096;

/** The segments of a path, as `walkPath` reads them. */
export interface PathWalk {
  move(x: number, y: number): void;
  line(x: number, y: number): void;
  curve(x1: number, y1: number, x2: number, y2: number, x: number, y: number): void;
  close(): void;
}

/** Calls `to` for each command of `d`. Numbers past a command's own repeat it, as in svg, with `L` after `M`. */
export function walkPath(d: PathData, to: PathWalk): void {
  let cmd = 'M';
  for (let j = 0; j < d.length; ) {
    const v = d[j]!;
    if (typeof v === 'string') {
      cmd = v;
      j++;
      if (v === 'Z') to.close();
    } else if (cmd === 'M') {
      to.move(v, d[j + 1] as number);
      cmd = 'L';
      j += 2;
    } else if (cmd === 'L') {
      to.line(v, d[j + 1] as number);
      j += 2;
    } else if (cmd === 'C') {
      to.curve(v, d[j + 1] as number, d[j + 2] as number, d[j + 3] as number, d[j + 4] as number, d[j + 5] as number);
      j += 6;
    } else j++;
  }
}

/** Steps per cubic: a quarter-circle arc of radius 200 px strays under 0.3 px. */
const STEPS = 16;

/** True when (`x`, `y`) is inside the area `d` fills by the nonzero rule, as svg fills a path. */
export function insidePath(d: PathData, x: number, y: number): boolean {
  let wind = 0;
  let [sx, sy, px, py] = [0, 0, 0, 0];
  const edge = (bx: number, by: number): void => {
    const side = (bx - px) * (y - py) - (x - px) * (by - py);
    if (py <= y) {
      if (by > y && side > 0) wind++;
    } else if (by <= y && side < 0) wind--;
    [px, py] = [bx, by];
  };
  walkPath(d, {
    move(mx, my) {
      edge(sx, sy);
      [sx, sy, px, py] = [mx, my, mx, my];
    },
    line: edge,
    curve(x1, y1, x2, y2, ex, ey) {
      const [ax, ay] = [px, py];
      for (let k = 1; k <= STEPS; k++) {
        const t = k / STEPS;
        const u = 1 - t;
        edge(u * u * u * ax + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * ex, u * u * u * ay + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * ey);
      }
    },
    close: () => edge(sx, sy),
  });
  edge(sx, sy);
  return wind !== 0;
}

/** `b` widened to at least 1 px each way about its center, as bars narrower than 1 px draw in 1 px columns. */
const grown = (b: Box): Box => (b.width >= 1 && b.height >= 1 ? b : { x: b.x + Math.min(0, b.width - 1) / 2, y: b.y + Math.min(0, b.height - 1) / 2, width: Math.max(1, b.width), height: Math.max(1, b.height) });

const finite = (b: Box): boolean => Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.width) && Number.isFinite(b.height);

/**
 * The hit index of `series`, the shown series in series order with their points' boxes left to right, drawn in a plot
 * `width` px wide and mirrored when `rtl`. Build it on the first pointer move after a draw and drop it on the next draw.
 */
export function hitIndex(series: readonly HitSeries[], width: number, rtl: boolean): HitIndex {
  const box = (s: number, i: number): Box => {
    const b = rtl ? mirrorBox(series[s]!.points.box(i), width) : series[s]!.points.box(i);
    return series[s]!.hit === 'shape' ? grown(b) : b;
  };
  const reach = (s: number, b: Box): number => series[s]!.radius ?? series[s]!.points.radius ?? Math.max(b.width, b.height) / 2 + NEAR;

  // Each `shape` and `nearest` point covers a rect of the grid: its box, or its center's reach. Typed arrays, since a
  // scatter can have 100,000 points.
  const total = series.reduce((n, s) => (s.hit === 'x' ? n : n + s.points.length), 0);
  const ids = new Int32Array(total * 2);
  const rects = new Float64Array(total * 4);
  let n = 0;
  /** Each `x` series' point indices by center x. */
  const byX: { s: number; order: Int32Array; xs: Float64Array }[] = [];
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  series.forEach(({ points, hit }, s) => {
    if (hit === 'x') {
      const centers = Float64Array.from({ length: points.length }, (_, i) => {
        const b = box(s, i);
        return finite(b) ? b.x + b.width / 2 : Number.NaN;
      });
      const order = Int32Array.from({ length: points.length }, (_, i) => i)
        .filter((i) => !Number.isNaN(centers[i]))
        .sort((a, b) => centers[a]! - centers[b]!);
      byX.push({ s, order, xs: Float64Array.from(order, (i) => centers[i]!) });
      return;
    }
    for (let i = 0; i < points.length; i++) {
      const b = box(s, i);
      if (!finite(b)) continue;
      const r = reach(s, b);
      const [hx, hy] = hit === 'shape' ? [b.width / 2, b.height / 2] : [r, r];
      const [cx, cy] = [b.x + b.width / 2, b.y + b.height / 2];
      rects.set([cx - hx, cy - hy, cx + hx, cy + hy], n * 4);
      ids.set([s, i], n * 2);
      n++;
      minX = Math.min(minX, cx - hx);
      minY = Math.min(minY, cy - hy);
      maxX = Math.max(maxX, cx + hx);
      maxY = Math.max(maxY, cy + hy);
    }
  });

  // A point goes in every cell its rect touches, so a find reads one cell. Counting sort: count, offset, fill.
  const cols = n ? Math.min(MAX_CELLS, Math.floor((maxX - minX) / CELL) + 1) : 0;
  const rows = n ? Math.min(MAX_CELLS, Math.floor((maxY - minY) / CELL) + 1) : 0;
  const col = (x: number): number => Math.min(cols - 1, Math.max(0, Math.floor((x - minX) / CELL)));
  const row = (y: number): number => Math.min(rows - 1, Math.max(0, Math.floor((y - minY) / CELL)));
  const starts = new Int32Array(cols * rows + 1);
  const cells = (id: number, each: (cell: number) => void): void => {
    const [c0, r0, c1, r1] = [col(rects[id * 4]!), row(rects[id * 4 + 1]!), col(rects[id * 4 + 2]!), row(rects[id * 4 + 3]!)];
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) each(r * cols + c);
  };
  for (let id = 0; id < n; id++) cells(id, (cell) => starts[cell + 1]!++);
  for (let k = 1; k < starts.length; k++) starts[k]! += starts[k - 1]!;
  const fill = starts.slice(0, -1);
  const entries = new Int32Array(starts[starts.length - 1]!);
  for (let id = 0; id < n; id++) cells(id, (cell) => (entries[fill[cell]!++] = id));

  /** True when (`s`, `i`) is drawn above (`t`, `j`). */
  const above = (s: number, i: number, t: number, j: number): boolean => s > t || (s === t && i > j);

  return {
    find(x, y) {
      let top: At | null = null;
      let near: At | null = null;
      let nearest = Infinity;
      if (n && x >= minX && x <= maxX && y >= minY && y <= maxY) {
        const cell = row(y) * cols + col(x);
        for (let k = starts[cell]!; k < starts[cell + 1]!; k++) {
          const [s, i] = [ids[entries[k]! * 2]!, ids[entries[k]! * 2 + 1]!];
          const b = box(s, i);
          if (series[s]!.hit === 'shape') {
            if (x < b.x || x > b.x + b.width || y < b.y || y > b.y + b.height) continue;
            const shape = series[s]!.points.shape?.(i);
            if (shape && !insidePath(rtl ? mirrorPath(shape, width) : shape, x, y)) continue;
            if (!top || above(s, i, top.series, top.index)) top = { series: s, index: i };
          } else {
            const d = Math.hypot(b.x + b.width / 2 - x, b.y + b.height / 2 - y);
            if (d <= reach(s, b) && (d < nearest || (d === nearest && near && above(s, i, near.series, near.index)))) [near, nearest] = [{ series: s, index: i }, d];
          }
        }
      }
      if (top || near) return top ?? near;
      let best: At | null = null;
      let dy = Infinity;
      for (const { s, order, xs } of byX) {
        if (order.length === 0) continue;
        // The first center at or past x, then whichever of it and the one before is closer.
        let [lo, hi] = [0, xs.length];
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (xs[mid]! < x) lo = mid + 1;
          else hi = mid;
        }
        const k = lo === xs.length || (lo > 0 && x - xs[lo - 1]! <= xs[lo]! - x) ? lo - 1 : lo;
        const i = order[k]!;
        const b = box(s, i);
        const d = Math.abs(b.y + b.height / 2 - y);
        if (d < dy || (d === dy && best && above(s, i, best.series, best.index))) [best, dy] = [{ series: s, index: i }, d];
      }
      return best;
    },
  };
}

/**
 * The shown point under svg px (`x`, `y`) of the plot `d` drew from `p` at `width` px, by a hit index built on the
 * first call. In polar coordinates only pieces hit by `shape` go in the index; the rest, and any px off every piece,
 * go by the polar system's angle rule, unless every series hits by `shape`: a radialBar ring with values as angles has
 * its category by radius, so only its piece names it. Make one per draw.
 */
export function pointFinder(p: Prepared, d: Drawn, width: number): (x: number, y: number) => At | null {
  const polar = typeof p.coords === 'object' ? p.coords : undefined;
  const angled = polar && d.shown.some((s) => s.entry.kind.hit !== 'shape');
  let index: HitIndex | undefined;
  const series = (): HitSeries[] => d.shown.map((s) => ({ points: polar && s.entry.kind.hit !== 'shape' ? { ...s.points, length: 0 } : s.points, hit: s.entry.kind.hit }));
  return (x, y) => (index ??= hitIndex(series(), width, d.layout.rtl)).find(x, y) ?? (angled ? (polar.hit(d, x, y) ?? null) : null);
}

/** Where the pointer plugs of one plot keep their search, so the highlight and the tooltip build one and name the same point. */
export interface PointerSearch {
  find?: (x: number, y: number) => At | null;
  /** The draw `find` was made for. */
  drawn?: Drawn;
}

/** The `pointFinder` of draw `d` that `shared` keeps, made on the first call after a new draw. */
export function sharedFinder(shared: PointerSearch, p: Prepared, d: Drawn, width: number): (x: number, y: number) => At | null {
  if (shared.drawn !== d) [shared.find, shared.drawn] = [pointFinder(p, d, width), d];
  return shared.find!;
}
