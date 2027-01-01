// Orthogonal edge routing after Lee 1961 and Hightower 1969 (maze routing on a grid), Wybrow,
// Marriott, Stuckey 2009 (orthogonal connector routing: route lines through the obstacle sides, a path cost of length
// plus a penalty per bend), Hart, Nilsson, Raphael 1968 (A*) and Pohl 1970 (weighted heuristic).
import type { Id } from '@flowact/data';
import type { EdgeId, Point } from './contract.ts';
import { portOf, portPoint, shareOf, sideOf, STUB, type EdgePath, type GraphLayout, type LayoutGraph, type NodeBox, type NodePort } from './layout.ts';

export interface OrthogonalOptions {
  /** Least space between a route and a box it passes, px. Default 12, half the layouts' default `nodeGap`. */
  readonly margin?: number;
  /** The box sides an edge may leave and enter by. Default all four. */
  readonly sides?: 'top-bottom' | 'left-right';
}

/** An obstacle: a node box grown by the margin. A route may run along its sides but not through its inside. */
interface Rect { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

/**
 * A point on a box side and the direction leaving the box there: 0 right, 1 down, 2 left, 3 up. `c` is what using it
 * adds to a route's cost: a side another route already ends on costs `SHARED`.
 */
interface Port { readonly x: number; readonly y: number; readonly d: number; readonly t: number; readonly c: number }

/** A found route, the sides it leaves and enters by, and where along them. */
interface Routed { readonly points: Point[]; readonly from: number; readonly to: number; readonly ft: number; readonly tt: number }

const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
/** A bend costs as much as this much length, px: a route takes a detour shorter than this to save one bend. */
const BEND = 32;
/** States a least cost search may settle before the route is searched again with a doubled heuristic. */
const BUDGET = 20_000;
/**
 * States all searches of one route may settle together, every area and both heuristics, before the route gives up its
 * margin. Without it a margin no route can keep made each wider area settle everything it reaches.
 */
const CAP = 2 * BUDGET;
/**
 * What an end costs on a side where another route already ends, px: two and a half bends, so a free side wins when it
 * is near, and a route between two boxes that both have one leaves and enters by free sides rather than share both.
 */
const SHARED = 80;
/** What a step costs on a line another route runs along, a bend and twice the length they share, so routes keep apart. */
const crowded = (shared: number): number => (shared > 0 ? BEND + 2 * shared : 0);

/** What a horizontal (`across` true) or vertical step on line `at` from `lo` to `hi` adds to a route's cost, px. */
type Crowd = (across: boolean, at: number, lo: number, hi: number) => number;

/** Uniform buckets over the obstacles: "is this point strictly inside one" and "which ones meet this rect". */
function obstacles(rects: readonly Rect[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, w = 0, h = 0;
  for (const r of rects) { x0 = Math.min(x0, r.x0); y0 = Math.min(y0, r.y0); x1 = Math.max(x1, r.x1); y1 = Math.max(y1, r.y1); w += r.x1 - r.x0; h += r.y1 - r.y0; }
  const n = rects.length;
  let cw = (2 * w) / n || 1, ch = (2 * h) / n || 1;
  const grow = Math.sqrt(((x1 - x0) / cw) * ((y1 - y0) / ch) / (4 * n + 16));
  if (grow > 1) { cw *= grow; ch *= grow; }
  const cols = n ? Math.max(1, Math.ceil((x1 - x0) / cw)) : 0, rows = n ? Math.max(1, Math.ceil((y1 - y0) / ch)) : 0;
  const col = (x: number) => Math.min(cols - 1, Math.max(0, Math.floor((x - x0) / cw)));
  const row = (y: number) => Math.min(rows - 1, Math.max(0, Math.floor((y - y0) / ch)));
  const cells: number[][] = Array.from({ length: cols * rows }, () => []);
  rects.forEach((r, k) => { for (let j = row(r.y0); j <= row(r.y1); j++) for (let i = col(r.x0); i <= col(r.x1); i++) cells[j * cols + i]!.push(k); });
  const stamp = new Int32Array(n);
  let visit = 0;
  return {
    bounds: { x0, y0, x1, y1 },
    inside(x: number, y: number): boolean {
      if (!(x > x0 && x < x1 && y > y0 && y < y1)) return false;
      for (const k of cells[row(y) * cols + col(x)]!) { const r = rects[k]!; if (r.x0 < x && x < r.x1 && r.y0 < y && y < r.y1) return true; }
      return false;
    },
    meet(a: Rect, each: (r: Rect) => void): void {
      if (!n || a.x1 < x0 || a.x0 > x1 || a.y1 < y0 || a.y0 > y1) return;
      visit++;
      for (let j = row(a.y0); j <= row(a.y1); j++) for (let i = col(a.x0); i <= col(a.x1); i++) {
        for (const k of cells[j * cols + i]!) if (stamp[k] !== visit) { stamp[k] = visit; each(rects[k]!); }
      }
    },
  };
}

type Obstacles = ReturnType<typeof obstacles>;

/** Ports at fraction `t` along each allowed side: right and left run down, bottom and top run right. */
function ports(b: NodeBox, t: number, sides: readonly number[], c = 0): Port[] {
  // Off the middle a port takes a whole px, so a line from it is drawn sharp.
  const across = (lo: number, size: number) => (t === 1 / 2 ? lo + size / 2 : Math.round(lo + t * size));
  const at = [
    { x: b.x + b.width, y: across(b.y, b.height) },
    { x: across(b.x, b.width), y: b.y + b.height },
    { x: b.x, y: across(b.y, b.height) },
    { x: across(b.x, b.width), y: b.y },
  ];
  return sides.map((s) => ({ ...at[s]!, d: s, t, c }));
}

/**
 * The fewest bends from heading `d` to arriving at a point `(ax, ay)` away while heading `din`. Ahead on the line
 * needs none; a perpendicular arrival needs one when the point is neither behind nor against `din`, else three; the
 * same heading needs two when the point is not behind, else four; the opposite heading needs two off the line, else
 * four. The search adds `BEND` times this to its heuristic.
 */
function bends(ax: number, ay: number, d: number, din: number): number {
  const ahead = ax * DX[d]! + ay * DY[d]!, off = d % 2 === 0 ? ay : ax;
  if (din === d) return ahead < 0 ? 4 : off === 0 ? 0 : 2;
  if (din === (d ^ 2)) return off === 0 ? 4 : 2;
  return ahead >= 0 && ax * DX[din]! + ay * DY[din]! >= 0 ? 1 : 3;
}

function sorted(values: number[]): number[] {
  values.sort((a, b) => a - b);
  return values.filter((v, i) => i === 0 || v !== values[i - 1]);
}

function lowerBound(values: readonly number[], v: number): number {
  let lo = 0, hi = values.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (values[mid]! < v) lo = mid + 1; else hi = mid; }
  return lo;
}

/**
 * A route from one of `starts` to one of `goals` inside `area`; null if there is none, undefined if more than `budget`
 * states were settled. Each start first steps `margin` out of its box and each goal `last`. The route lines are the area's sides, the stub
 * ends' coordinates, the sides of the obstacles inside the area and `lines` (x values, then y values) inside it, so the inside of an obstacle is never split by a line: a step between two neighboring lines is inside one
 * exactly when its midpoint is. The grid is not built: A* asks for each step as it reaches it. Cost is length plus
 * `BEND` per bend. The heuristic, length plus the fewest bends to the nearest goal, never overestimates; `weight`
 * above 1 multiplies it, which settles fewer states for a route that may bend more.
 */
function search(area: Rect, starts: readonly Port[], goals: readonly Port[], margin: number, last: number, blocks: Obstacles, weight: number, budget: number, left: { n: number }, crowd: Crowd, lines: readonly (readonly number[])[]): Routed | 'none' | 'wider' | 'over' {
  const stub = (p: Port, step = margin): Point => ({ x: p.x + DX[p.d]! * step, y: p.y + DY[p.d]! * step });
  /** Whether no obstacle holds the end of the port's step or lies across what the step has past `margin`. */
  const open = (step: number) => (p: Port) => {
    const u = stub(p), v = stub(p, step);
    let hit = blocks.inside(v.x, v.y);
    if (step > margin) blocks.meet({ x0: Math.min(u.x, v.x), y0: Math.min(u.y, v.y), x1: Math.max(u.x, v.x), y1: Math.max(u.y, v.y) }, (r) => { hit ||= r.x0 < Math.max(u.x, v.x) && Math.min(u.x, v.x) < r.x1 && r.y0 < Math.max(u.y, v.y) && Math.min(u.y, v.y) < r.y1; });
    return !hit;
  };
  const from = starts.filter(open(margin)), to = goals.filter(open(last));
  if (!from.length || !to.length) return 'none';
  const xs = [area.x0, area.x1], ys = [area.y0, area.y1];
  const ends = to.map((p) => stub(p, last));
  for (const s of [...from.map((p) => stub(p)), ...ends]) { xs.push(s.x); ys.push(s.y); }
  blocks.meet(area, (r) => {
    for (const x of [r.x0, r.x1]) if (x > area.x0 && x < area.x1) xs.push(x);
    for (const y of [r.y0, r.y1]) if (y > area.y0 && y < area.y1) ys.push(y);
  });
  for (const x of lines[0]!) if (x > area.x0 && x < area.x1) xs.push(x);
  for (const y of lines[1]!) if (y > area.y0 && y < area.y1) ys.push(y);
  // The middle of each gap wider than two margins is a line too: a route there keeps clear of the routes along the
  // gap's sides.
  const mids = (v: number[]) => { const u = sorted(v); for (let k = 1, n = u.length; k < n; k++) if (u[k]! - u[k - 1]! > 2 * Math.max(margin, 8)) u.push(Math.round((u[k]! + u[k - 1]!) / 2)); return sorted(u); };
  const X = mids(xs), Y = mids(ys), ny = Y.length;
  const goalAt = new Map<number, number[]>();
  ends.forEach((s, g) => { const c = lowerBound(X, s.x) * ny + lowerBound(Y, s.y); goalAt.set(c, [...(goalAt.get(c) ?? []), g]); });
  const h = (i: number, j: number, d: number) => ends.reduce((m, s, t) => {
    const ax = s.x - X[i]!, ay = s.y - Y[j]!;
    return Math.min(m, Math.abs(ax) + Math.abs(ay) + BEND * bends(ax, ay, d, to[t]!.d ^ 2));
  }, Infinity);

  // Binary heap of states ordered by f, then by push order. A state is (cell * 4 + direction); a goal reached is -1 - g.
  const hf: number[] = [], hh: number[] = [], hk: number[] = [], hs: number[] = [];
  let seq = 0;
  const less = (a: number, b: number) => hf[a]! < hf[b]! || (hf[a] === hf[b] && (hh[a]! < hh[b]! || (hh[a] === hh[b] && hs[a]! < hs[b]!)));
  const swap = (a: number, b: number) => { [hf[a], hf[b]] = [hf[b]!, hf[a]!]; [hh[a], hh[b]] = [hh[b]!, hh[a]!]; [hk[a], hk[b]] = [hk[b]!, hk[a]!]; [hs[a], hs[b]] = [hs[b]!, hs[a]!]; };
  const push = (f: number, k: number, rest: number) => {
    let i = hf.length;
    hf.push(f); hh.push(rest); hk.push(k); hs.push(seq++);
    while (i && less(i, (i - 1) >> 1)) { swap(i, (i - 1) >> 1); i = (i - 1) >> 1; }
  };
  const pop = (): number => {
    const k = hk[0]!, last = hf.length - 1;
    swap(0, last); hf.pop(); hh.pop(); hk.pop(); hs.pop();
    for (let i = 0; ;) {
      const l = 2 * i + 1, r = l + 1;
      let m = i;
      if (l < hf.length && less(l, m)) m = l;
      if (r < hf.length && less(r, m)) m = r;
      if (m === i) break;
      swap(i, m); i = m;
    }
    return k;
  };

  const g = new Map<number, number>(), back = new Map<number, number>(), done = new Set<number>();
  let wall = false;
  from.forEach((p, s) => {
    const q = stub(p), i = lowerBound(X, q.x), j = lowerBound(Y, q.y), k = (i * ny + j) * 4 + p.d;
    if (g.has(k)) return;
    g.set(k, p.c); back.set(k, -1 - s); const r = h(i, j, p.d); push(p.c + weight * r, k, r);
  });
  while (hf.length) {
    const k = pop();
    if (k < 0) {
      const goal = to[-1 - k]!, start = (s: number) => from[-1 - s]!, points: Point[] = [{ x: goal.x, y: goal.y }];
      let s = back.get(k)!;
      for (; s >= 0; s = back.get(s)!) { const c = (s - (s % 4)) / 4; points.push({ x: X[Math.floor(c / ny)]!, y: Y[c % ny]! }); }
      points.push({ x: start(s).x, y: start(s).y });
      return { points: points.reverse(), from: start(s).d, to: goal.d, ft: start(s).t, tt: goal.t };
    }
    if (done.has(k)) continue;
    if (done.add(k).size > budget || --left.n < 0) return 'over';
    const d = k % 4, c = (k - d) / 4, i = Math.floor(c / ny), j = c % ny, cost = g.get(k)!;
    if (i === 0 || j === 0 || i === X.length - 1 || j === ny - 1) wall = true;
    for (const t of goalAt.get(c) ?? []) {
      const total = cost + (d === (to[t]!.d ^ 2) ? 0 : BEND) + to[t]!.c;
      if (total < (g.get(-1 - t) ?? Infinity)) { g.set(-1 - t, total); back.set(-1 - t, k); push(total, -1 - t, 0); }
    }
    for (let nd = 0; nd < 4; nd++) {
      if (nd === (d ^ 2)) continue;
      const ni = i + DX[nd]!, nj = j + DY[nd]!;
      if (ni < 0 || nj < 0 || ni >= X.length || nj >= ny) continue;
      if (nd % 2 === 0 ? blocks.inside((X[i]! + X[ni]!) / 2, Y[j]!) : blocks.inside(X[i]!, (Y[j]! + Y[nj]!) / 2)) continue;
      const step = nd % 2 === 0 ? crowd(true, Y[j]!, Math.min(X[i]!, X[ni]!), Math.max(X[i]!, X[ni]!)) : crowd(false, X[i]!, Math.min(Y[j]!, Y[nj]!), Math.max(Y[j]!, Y[nj]!));
      const nk = (ni * ny + nj) * 4 + nd, nc = cost + Math.abs(X[ni]! - X[i]!) + Math.abs(Y[nj]! - Y[j]!) + (nd === d ? 0 : BEND) + step;
      if (nc < (g.get(nk) ?? Infinity)) { g.set(nk, nc); back.set(nk, k); const r = h(ni, nj, nd); push(nc + weight * r, nk, r); }
    }
  }
  return wall ? 'wider' : 'none';
}

/** Drops repeated points and the middle one of three on one line. */
function simplify(points: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const a = out[out.length - 2], b = out[out.length - 1];
    if (b && b.x === p.x && b.y === p.y) continue;
    if (a && b && ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y))) out[out.length - 1] = p;
    else out.push(p);
  }
  return out.length === 1 ? [out[0]!, out[0]!] : out;
}

const grown = (b: NodeBox, m: number): Rect => ({ x0: b.x - m, y0: b.y - m, x1: b.x + b.width + m, y1: b.y + b.height + m });

/** Whether box `b` holds box `c`. */
const holds = (b: NodeBox, c: NodeBox): boolean => b.x <= c.x && b.y <= c.y && b.x + b.width >= c.x + c.width && b.y + b.height >= c.y + c.height;

/** A route to draw: an edge or a parent line, its two boxes, and whether it runs along the hierarchy (parent to child) and ends
 * in an arrowhead (an edge). `pa` and `pb` are the ports of a node its ends stay at (`LayoutNode.ports`). */
interface Link { readonly a: NodeBox; readonly b: NodeBox; readonly loop: boolean; readonly tree: boolean; readonly arrow: boolean; readonly pa?: Port | undefined; readonly pb?: Port | undefined; routed?: Routed; ta?: number; tb?: number; lines?: { readonly link: unknown }[][] }

/**
 * Orthogonal paths for a layout's edges and parent lines. Works on any `GraphLayout`, from
 * `layered`, `tree` or fixed positions, and keeps its boxes. Every segment is horizontal or vertical and no segment
 * passes through the inside of a node box, its own two included; a box that holds a child's box (a container) is not
 * an obstacle. Each end leaves its box at a side midpoint (a self loop at one third and comes back at two thirds),
 * steps `margin` out and follows the least cost route around the other boxes grown by `margin`, a bend costing as much
 * as 32 px of length and an end on a side another route already ends on as much as 64. A search that settles 20,000
 * states starts over with its heuristic doubled, which may bend more. The route is searched first near its two boxes,
 * then in areas four times wider, up to the whole layout. If no route keeps `margin` (boxes closer than twice that),
 * routes may touch box sides; only an end covered by an overlapping box gets a route that ignores the boxes. A box of
 * zero width or height has no inside, so only the margin keeps routes off it.
 * A step along a container side less than a margin off costs as a shared line, up to two margins off a quarter of its
 * length, and for a link between two boxes that both touch one side of all boxes' bounding box (the hull), a step more
 * than a margin (16 px for an edge, whose last step is that long) past that side costs as a shared line too.
 * Ends then share no point: the lines from a parent to its children (an edge from a node's `parent` to it, or a parent
 * line) leave by one point, a trunk, and every other end on that side gets its own point, spread along the side in the
 * order of where the other end lies, the trunk or a child's line from its parent kept at the middle. A route whose end
 * moved is searched again from its new point; if none keeps clear of the boxes it keeps the midpoint. Last, the Z
 * shaped lines a parent sends by one side share one bus, moved to the middle of the room the grown boxes and the
 * container sides (a margin off) leave it, unless another route runs on that line.
 * Where the room allows, an edge's last turn is then at least 16 px before its end, so the arrowhead does not cover it.
 * An end at a port of its node (`LayoutNode.ports`) leaves from there, whatever `sides` allows.
 * `reversed` is copied from the layout. A parent line is routed when the child's `parent` is a box of the layout. Same
 * input, same result. Throws `RangeError` on a duplicate edge id, an edge end without a box, or a margin that is not a
 * finite number of 0 or more.
 */
export function orthogonal(graph: LayoutGraph, layout: GraphLayout, options: OrthogonalOptions = {}): GraphLayout {
  const { margin = 12, sides } = options;
  if (!(Number.isFinite(margin) && margin >= 0)) throw new RangeError(`orthogonal: margin must be a finite number of 0 or more, got ${margin}`);
  const allowed = sides === 'top-bottom' ? [1, 3] : sides === 'left-right' ? [0, 2] : [0, 1, 2, 3];
  const boxes = [...layout.nodes.values()];
  const parentOf = new Map(graph.nodes.map((v) => [v.id, v.parent]));
  const shells = new Set<NodeBox>();
  for (const v of graph.nodes) {
    const p = v.parent === undefined || v.parent === v.id ? undefined : layout.nodes.get(v.parent), c = layout.nodes.get(v.id);
    if (p && c && holds(p, c)) shells.add(p);
  }
  const solid = boxes.filter((b) => !shells.has(b));
  const near = obstacles(solid.map((b) => grown(b, margin)));
  let exact: Obstacles | undefined;
  const none = obstacles([]);

  // The lines routes run along, each run with its owner: the lines a parent sends to its children share one (the
  // parent's box) and may run together as a trunk; a container's sides have none, so routes cross them but do not run
  // along them.
  interface Run { readonly lo: number; readonly hi: number; readonly owner: unknown; readonly link: Link | null }
  const runs = [new Map<number, Run[]>(), new Map<number, Run[]>()];
  const lay = (across: boolean, at: number, p: number, q: number, owner: unknown, link: Link | null) => {
    const line = runs[across ? 0 : 1]!;
    let list = line.get(at);
    if (!list) line.set(at, (list = []));
    list.push({ lo: Math.min(p, q), hi: Math.max(p, q), owner, link });
    link?.lines!.push(list);
  };
  const trace = (points: readonly Point[], owner: unknown, link: Link) => {
    link.lines = [];
    for (let k = 1; k < points.length; k++) {
      const p = points[k - 1]!, q = points[k]!;
      if (p.y === q.y && p.x !== q.x) lay(true, p.y, p.x, q.x, owner, link);
      else if (p.x === q.x && p.y !== q.y) lay(false, p.x, p.y, q.y, owner, link);
    }
  };
  const lift = (link: Link) => {
    for (const list of link.lines as Run[][]) for (let k = list.length - 1; k >= 0; k--) if (list[k]!.link === link) list.splice(k, 1);
  };
  // A container side is a wall: a route crosses it but keeps two margins off along it where it can, and the lines a
  // margin to either side of it are route lines, so a route that must run beside it can keep one margin.
  const walls: { readonly across: boolean; readonly at: number; readonly lo: number; readonly hi: number }[] = [];
  for (const b of shells) {
    walls.push({ across: true, at: b.y, lo: b.x, hi: b.x + b.width }, { across: true, at: b.y + b.height, lo: b.x, hi: b.x + b.width });
    walls.push({ across: false, at: b.x, lo: b.y, hi: b.y + b.height }, { across: false, at: b.x + b.width, lo: b.y, hi: b.y + b.height });
  }
  for (const w of walls) lay(w.across, w.at, w.lo, w.hi, null, null);
  const beside = [walls.filter((w) => !w.across).flatMap((w) => [w.at - margin, w.at + margin]), walls.filter((w) => w.across).flatMap((w) => [w.at - margin, w.at + margin])];
  // The boxes' bounding box (hull): a link between two boxes that both touch one of its sides keeps within a margin of
  // that side, so a link between two boxes of the outer row turns a bracket a margin out of the diagram, the same on
  // both ends, rather than swing farther out or cut through the tree inside.
  const hull = boxes.reduce((h, b) => ({ x0: Math.min(h.x0, b.x), y0: Math.min(h.y0, b.y), x1: Math.max(h.x1, b.x + b.width), y1: Math.max(h.y1, b.y + b.height) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
  const ownerOf = (l: Link): unknown => (l.tree ? l.a : l);

  /** The route from one of `starts` to one of `goals`; with `strict`, null when none keeps clear of the boxes. */
  const route = (l: Link, starts: readonly Port[], goals: readonly Port[], strict: boolean): Routed | null => {
    const { a, b } = l, owner = ownerOf(l);
    const both = (f: (q: NodeBox) => number, v: number) => f(a) === v && f(b) === v;
    const rim = l.arrow ? Math.max(margin, STUB) : margin;
    const lim = {
      x0: both((q) => q.x, hull.x0) ? hull.x0 - rim : -Infinity, x1: both((q) => q.x + q.width, hull.x1) ? hull.x1 + rim : Infinity,
      y0: both((q) => q.y, hull.y0) ? hull.y0 - rim : -Infinity, y1: both((q) => q.y + q.height, hull.y1) ? hull.y1 + rim : Infinity,
    };
    const crowd: Crowd = (across, at, lo, hi) => {
      const overlap = (p: number, q: number) => Math.max(0, Math.min(hi, q) - Math.max(lo, p));
      let shared = 0, near = 0;
      for (const r of runs[across ? 0 : 1]!.get(at) ?? []) if (r.owner !== owner) shared += overlap(r.lo, r.hi);
      // Along a wall less than a margin off counts as shared, up to two margins off a quarter of the length.
      for (const w of walls) {
        const off = Math.abs(w.at - at);
        if (w.across === across && off && off < 2 * margin) { if (off < margin) shared += overlap(w.lo, w.hi); else near += overlap(w.lo, w.hi); }
      }
      // Length more than a margin past a hull side both boxes touch counts as shared: out there it is a detour.
      const [h0, h1, g0, g1] = across ? [lim.y0, lim.y1, lim.x0, lim.x1] : [lim.x0, lim.x1, lim.y0, lim.y1];
      shared += at < h0 || at > h1 ? hi - lo : Math.max(0, g0 - lo) + Math.max(0, hi - g1);
      return crowded(shared) + near / 4;
    };
    const attempt = (blocks: Obstacles, m: number, cap: number, last = m): Routed | null => {
      const whole = { x0: blocks.bounds.x0 - 1, y0: blocks.bounds.y0 - 1, x1: blocks.bounds.x1 + 1, y1: blocks.bounds.y1 + 1 };
      const ends = { x0: Math.min(a.x, b.x) - m, y0: Math.min(a.y, b.y) - m, x1: Math.max(a.x + a.width, b.x + b.width) + m, y1: Math.max(a.y + a.height, b.y + b.height) + m };
      const left = { n: cap };
      for (let pad = last + 1; ; pad *= 4) {
        const area = { x0: ends.x0 - pad, y0: ends.y0 - pad, x1: ends.x1 + pad, y1: ends.y1 + pad };
        const all = area.x0 <= whole.x0 && area.y0 <= whole.y0 && area.x1 >= whole.x1 && area.y1 >= whole.y1;
        let found = search(area, starts, goals, m, last, blocks, 1, BUDGET, left, crowd, beside);
        if (found === 'over' && left.n > 0) found = search(area, starts, goals, m, last, blocks, 2, Infinity, left, crowd, beside);
        if (typeof found !== 'string') return found;
        if (found !== 'wider' || all || left.n <= 0) return null;
      }
    };
    return (l.arrow && margin < STUB ? attempt(near, margin, CAP, STUB) : null) ?? attempt(near, margin, CAP) ?? attempt((exact ??= obstacles(solid.map((q) => grown(q, 0)))), 0, Infinity) ?? (strict ? null : attempt(none, 0, Infinity));
  };

  const box = (id: Id, what: string) => {
    const b = layout.nodes.get(id);
    if (!b) throw new RangeError(`orthogonal: ${what} has an end that is not in the layout`);
    return b;
  };
  const nodes = graph.edges.some((e) => e.sourcePort !== undefined || e.targetPort !== undefined) ? new Map(graph.nodes.map((v) => [v.id, v])) : undefined;
  const portIn = (id: Id, b: NodeBox, name: string | undefined): Port | undefined => {
    const p: NodePort | undefined = portOf(nodes?.get(id)?.ports, name);
    return p && { ...portPoint(b, p), d: sideOf(p), t: shareOf(p), c: 0 };
  };
  const links: Link[] = [];
  const seen = new Set<EdgeId>();
  for (const e of graph.edges) {
    if (seen.has(e.id)) throw new RangeError(`orthogonal: duplicate edge id ${e.id}`);
    seen.add(e.id);
    const a = box(e.source, `edge ${e.id}`), b = box(e.target, `edge ${e.id}`), pa = portIn(e.source, a, e.sourcePort), pb = portIn(e.target, b, e.targetPort);
    links.push({ a, b, loop: e.source === e.target, tree: !pa && !pb && e.source !== e.target && parentOf.get(e.target) === e.source, arrow: true, pa, pb });
  }
  const lines: [Id, Link | EdgePath][] = [];
  for (const [child, path] of layout.parents) {
    const p = parentOf.get(child), a = p === undefined ? undefined : layout.nodes.get(p), b = layout.nodes.get(child);
    if (a && b) { const l = { a, b, loop: p === child, tree: p !== child, arrow: false }; links.push(l); lines.push([child, l]); }
    else lines.push([child, path]);
  }

  // First pass: each route in input order, an end on a side that holds another route's end costing `SHARED`. A side
  // holds slots: `trunk` for the lines a parent sends to its children, `tree` for a child's line from its parent, and
  // a link of its own for any other end.
  type Slot = Link | 'trunk' | 'tree';
  const used = new Map<NodeBox, Slot[][]>();
  const at = (b: NodeBox, side: number): Slot[] => { let s = used.get(b); if (!s) used.set(b, (s = [[], [], [], []])); return s[side]!; };
  const slot = (l: Link, end: 'a' | 'b'): Slot => (l.tree ? (end === 'a' ? 'trunk' : 'tree') : l);
  // A free side offers its midpoint; a side that holds another slot offers its quarters, where spreading will put the
  // end, at a cost.
  const offer = (b: NodeBox, mine: Slot): Port[] => allowed.flatMap((side) => (at(b, side).some((s) => s !== mine) ? [...ports(b, 1 / 4, [side], SHARED), ...ports(b, 3 / 4, [side], SHARED)] : ports(b, 1 / 2, [side])));
  for (const l of links) {
    const [sa, sb] = [slot(l, 'a'), slot(l, 'b')];
    const r = route(l, l.pa ? [l.pa] : l.loop ? ports(l.a, 1 / 3, allowed) : offer(l.a, sa), l.pb ? [l.pb] : l.loop ? ports(l.b, 2 / 3, allowed) : offer(l.b, sb), false)!;
    l.routed = r;
    trace(r.points, ownerOf(l), l);
    for (const [b, side, s] of [[l.a, r.from, sa], [l.b, r.to, sb]] as const) { const list = at(b, side); if (!list.includes(s)) list.push(s); }
  }

  // Second pass: on each side with more than one slot, each slot gets its own point. A self loop keeps its thirds, and
  // an end at a port stays there.
  const centerOn = (b: NodeBox, side: number) => (side % 2 === 0 ? b.y + b.height / 2 : b.x + b.width / 2);
  for (const [b, all] of used) all.forEach((held, side) => {
    const list = held.filter((s) => typeof s === 'string' || (!s.loop && !(s.a === b && s.pa && s.routed!.from === side) && !(s.b === b && s.pb && s.routed!.to === side)));
    if (list.length < 2) return;
    // Where the first pass ended it along the side, then where the other end lies; a trunk's children by their mean.
    const first = (s: Slot): number => (typeof s === 'string' ? 1 / 2 : s.a === b && s.routed!.from === side ? s.routed!.ft : s.routed!.tt);
    const key = (s: Slot): number => {
      if (s === 'tree') return centerOn(links.find((l) => l.tree && l.b === b && l.routed!.to === side)!.a, side);
      if (s !== 'trunk') return centerOn(s.a === b && s.routed!.from === side ? s.b : s.a, side);
      const far = links.filter((l) => l.tree && l.a === b && l.routed!.from === side).map((l) => centerOn(l.b, side));
      return far.reduce((m, v) => m + v, 0) / far.length;
    };
    const order = list.map((s, i) => ({ s, f: first(s), k: key(s), i })).sort((p, q) => p.f - q.f || p.k - q.k || p.i - q.i);
    const mid = order.findIndex((o) => o.s === 'trunk' || o.s === 'tree');
    const place = (part: typeof order, lo: number, hi: number) => part.forEach((o, i) => {
      const t = lo + ((hi - lo) * (i + 1)) / (part.length + 1);
      if (o.s === 'trunk' || o.s === 'tree') return;
      if (o.s.a === b && o.s.routed!.from === side) o.s.ta = t;
      if (o.s.b === b && o.s.routed!.to === side) o.s.tb = t;
    });
    if (mid < 0) place(order, 0, 1);
    else { place(order.slice(0, mid), 0, 1 / 2); place(order.slice(mid + 1), 1 / 2, 1); }
  });
  for (const l of links) {
    if (l.ta === undefined && l.tb === undefined) continue;
    const r = l.routed!;
    lift(l);
    const again = route(l, l.pa ? [l.pa] : ports(l.a, l.ta ?? 1 / 2, [r.from]), l.pb ? [l.pb] : ports(l.b, l.tb ?? 1 / 2, [r.to]), true);
    if (again) l.routed = again;
    trace(l.routed!.points, ownerOf(l), l);
  }

  // Third pass: the lines a parent sends to its children by one side turn on one bus, the cross line of each Z shaped
  // route (out of the parent, across, on into the child). It moves to the middle of the room all of them leave it,
  // between the boxes grown by the margin and a margin off the walls, so the gap is the same on both sides of it.
  const trunks = new Map<NodeBox, Link[][]>();
  for (const l of links) if (l.tree) { let s = trunks.get(l.a); if (!s) trunks.set(l.a, (s = [[], [], [], []])); s[l.routed!.from]!.push(l); }
  for (const [a, all] of trunks) all.forEach((group, side) => {
    const n = side % 2 === 0 ? 'x' : 'y', t = side % 2 === 0 ? 'y' : 'x';
    let lo = -Infinity, hi = Infinity, bus: number | undefined;
    const zs: [Link, Point[]][] = [];
    for (const l of group) {
      const p = simplify(l.routed!.points);
      if (p.length === 2) continue;
      if (p.length !== 4 || p[1]![n] !== p[2]![n] || (p[1]![n] - p[0]![n]) * (p[3]![n] - p[1]![n]) <= 0 || (bus ??= p[1]![n]) !== p[1]![n]) return;
      zs.push([l, p]);
      const t0 = Math.min(p[1]![t], p[2]![t]), t1 = Math.max(p[1]![t], p[2]![t]);
      lo = Math.max(lo, Math.min(p[0]![n], p[3]![n]));
      hi = Math.min(hi, Math.max(p[0]![n], p[3]![n]));
      for (const b of solid) {
        const g = grown(b, margin), [g0, g1, h0, h1] = n === 'x' ? [g.x0, g.x1, g.y0, g.y1] : [g.y0, g.y1, g.x0, g.x1];
        if (!(h0 < t1 && h1 > t0)) continue;
        if (g1 <= bus) lo = Math.max(lo, g1);
        else if (g0 >= bus) hi = Math.min(hi, g0);
        else return;
      }
      for (const w of walls) {
        if (w.across === (n === 'y') && w.lo < t1 && w.hi > t0) {
          if (w.at < bus) lo = Math.max(lo, w.at + margin);
          else if (w.at > bus) hi = Math.min(hi, w.at - margin);
          else return;
        }
      }
    }
    const c = Math.round((lo + hi) / 2);
    if (bus === undefined || c === bus || !(lo <= c && c <= hi)) return;
    // Not onto another route's line.
    for (const [, p] of zs) {
      const t0 = Math.min(p[1]![t], p[2]![t]), t1 = Math.max(p[1]![t], p[2]![t]);
      if ((runs[n === 'y' ? 0 : 1]!.get(c) ?? []).some((r) => r.owner !== a && r.lo < t1 && r.hi > t0)) return;
    }
    for (const [l, p] of zs) {
      lift(l);
      l.routed = { ...l.routed!, points: [p[0]!, { ...p[1]!, [n]: c }, { ...p[2]!, [n]: c }, p[3]!] };
      trace(l.routed.points, a, l);
    }
  });

  // Fourth pass: a link off the hierarchy (a dotted or cross line) whose route crosses a parent's line moves one of its
  // middle segments to another line in the same gap: between the nearest grown box sides on either side of it and its
  // bends. The lines tried are those sides, the parent lines in the gap and the middles between them; one is taken when
  // it crosses fewer parent lines, meets no grown box, keeps each end's first step a margin long and shares no line with
  // another route. Of those it takes the one that crosses fewest, then runs farthest (up to a margin) from the routes
  // alongside, then moves least. Only a link that crosses a parent line is tried, and a crossing is found by a binary
  // search over the parent lines, which this pass does not move, so a forest pays little.
  if (links.some((l) => l.tree)) {
    // The parent lines' runs on each axis, horizontal first, sorted by their line.
    const fixed = runs.map((line) => [...line].flatMap(([at, list]) => list.filter((r) => r.link?.tree).map((r) => ({ at, lo: r.lo, hi: r.hi }))).sort((p, q) => p.at - q.at));
    const lineOf = fixed.map((list) => list.map((r) => r.at));
    /** The parent lines segment `p`-`q` crosses. */
    const cross = (p: Point, q: Point): number => {
      const across = p.y === q.y, o = across ? 1 : 0, at = across ? p.y : p.x, lo = across ? Math.min(p.x, q.x) : Math.min(p.y, q.y), hi = across ? Math.max(p.x, q.x) : Math.max(p.y, q.y);
      let count = 0;
      for (let i = lowerBound(lineOf[o]!, lo), list = fixed[o]!; i < list.length && list[i]!.at < hi; i++) if (list[i]!.at > lo && list[i]!.lo < at && at < list[i]!.hi) count++;
      return count;
    };
    const meets = (p: Point, q: Point, r: Rect) => Math.min(p.x, q.x) < r.x1 && Math.max(p.x, q.x) > r.x0 && Math.min(p.y, q.y) < r.y1 && Math.max(p.y, q.y) > r.y0;
    /** Whether segment `p`-`q` meets a grown box other than those of `own`, or the box of one of `own`. */
    const blocked = (p: Point, q: Point, own: readonly NodeBox[]) => {
      let hit = own.some((b) => meets(p, q, grown(b, 0)));
      near.meet({ x0: Math.min(p.x, q.x), y0: Math.min(p.y, q.y), x1: Math.max(p.x, q.x), y1: Math.max(p.y, q.y) }, (r) => {
        hit ||= meets(p, q, r) && !own.some((b) => r.x0 === b.x - margin && r.y0 === b.y - margin && r.x1 === b.x + b.width + margin && r.y1 === b.y + b.height + margin);
      });
      return hit;
    };
    for (const l of links) {
      if (l.tree || l.loop) continue;
      const p = simplify(l.routed!.points);
      let now = 0;
      for (let k = 1; k < p.length; k++) now += cross(p[k - 1]!, p[k]!);
      if (!now) continue;
      let best = { points: p, count: now, clear: 0, shift: 0 };
      for (let k = 1; k + 2 < p.length; k++) {
        const across = p[k]!.y === p[k + 1]!.y, n = across ? 'y' : 'x', t = across ? 'x' : 'y';
        const old = p[k]![n], before = p[k - 1]![n], after = p[k + 2]![n];
        const t0 = Math.min(p[k]![t], p[k + 1]![t]), t1 = Math.max(p[k]![t], p[k + 1]![t]);
        // The gap: up to the nearest grown box side on each side across the segment's span, and the bends' lines.
        let lo = Math.min(old, before, after), hi = Math.max(old, before, after);
        near.meet(across ? { x0: t0, y0: lo, x1: t1, y1: hi } : { x0: lo, y0: t0, x1: hi, y1: t1 }, (r) => {
          const [a0, a1, s0, s1] = across ? [r.x0, r.x1, r.y0, r.y1] : [r.y0, r.y1, r.x0, r.x1];
          if (!(a0 < t1 && a1 > t0)) return;
          if (s1 <= old) lo = Math.max(lo, s1);
          else if (s0 >= old) hi = Math.min(hi, s0);
        });
        const values = [lo, hi];
        for (let i = lowerBound(lineOf[across ? 0 : 1]!, lo), list = fixed[across ? 0 : 1]!; i < list.length && list[i]!.at < hi; i++) values.push(list[i]!.at);
        const u = sorted(values);
        for (let i = 1, m = u.length; i < m; i++) u.push(Math.round((u[i - 1]! + u[i]!) / 2));
        const here = cross(p[k - 1]!, p[k]!) + cross(p[k]!, p[k + 1]!) + cross(p[k + 1]!, p[k + 2]!);
        for (const v of sorted(u)) {
          const shift = Math.abs(v - old);
          // Each bend stays on the side of its neighbor it was on; an end's first step stays a margin long.
          if (!shift || Math.sign(v - before) !== Math.sign(old - before) || Math.sign(v - after) !== Math.sign(old - after)) continue;
          if ((k === 1 && Math.abs(v - before) < margin) || (k + 2 === p.length - 1 && Math.abs(v - after) < Math.min(Math.abs(old - after), Math.max(margin, STUB)))) continue;
          const q = p.map((o, j) => (j === k || j === k + 1 ? { ...o, [n]: v } : o));
          const count = now - here + cross(q[k - 1]!, q[k]!) + cross(q[k]!, q[k + 1]!) + cross(q[k + 1]!, q[k + 2]!);
          if (count > best.count || (count === best.count && best.points === p)) continue;
          if (blocked(q[k]!, q[k + 1]!, []) || blocked(q[k - 1]!, q[k]!, [l.a, l.b]) || blocked(q[k + 1]!, q[k + 2]!, [l.a, l.b])) continue;
          // How far it runs from the nearest route alongside, up to a margin: none on its line, the farther the better.
          let clear = margin;
          for (const [line, list] of runs[across ? 0 : 1]!) if (Math.abs(line - v) < clear && list.some((r) => r.link !== l && r.lo < t1 && r.hi > t0)) clear = Math.abs(line - v);
          if (clear && (count < best.count || clear > best.clear || (clear === best.clear && shift < best.shift))) best = { points: q, count, clear, shift };
        }
      }
      if (best.points === p) continue;
      lift(l);
      l.routed = { ...l.routed!, points: best.points };
      trace(best.points, ownerOf(l), l);
    }
  }

  const edges = new Map<EdgeId, EdgePath>();
  graph.edges.forEach((e, i) => edges.set(e.id, { points: simplify(links[i]!.routed!.points), reversed: layout.edges.get(e.id)?.reversed ?? false }));
  const parents = new Map<Id, EdgePath>();
  for (const [child, l] of lines) parents.set(child, 'points' in l ? l : { points: simplify(l.routed!.points), reversed: false });

  let x0 = 0, y0 = 0, x1 = 0, y1 = 0;
  const reach = (x: number, y: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const b of boxes) { reach(b.x, b.y); reach(b.x + b.width, b.y + b.height); }
  for (const map of [edges, parents]) for (const p of map.values()) for (const q of p.points) reach(q.x, q.y);
  return { nodes: layout.nodes, edges, parents, width: x1 - x0, height: y1 - y0 };
}
