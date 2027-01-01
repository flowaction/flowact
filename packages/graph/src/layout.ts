import type { Id } from '@flowact/data';
import type { EdgeId, Point } from './contract.ts';

/** The box side a port is on. In an RTL view left and right are mirrored, as x is. */
export type PortSide = 'top' | 'right' | 'bottom' | 'left';

/** A named point on a node's border where edges start and end. */
export interface NodePort {
  /** Unique in its node; what `GraphEdge.sourcePort` and `targetPort` hold. */
  readonly id: string;
  readonly side: PortSide;
  /** How far along the side, 0 (left or top) to 1. Default 0.5, the middle. */
  readonly at?: number;
  /** What the port is called in names and announcements. Default the id. */
  readonly label?: string;
}

/** A node to lay out: its size, and with `fixed` a point the layout keeps. */
export interface LayoutNode {
  readonly id: Id;
  readonly width: number;
  readonly height: number;
  readonly fixed?: Point;
  readonly parent?: Id;
  readonly ports?: readonly NodePort[];
}

export interface LayoutEdge {
  readonly id: EdgeId;
  readonly source: Id;
  readonly target: Id;
  /**
   * How the edge's ends are drawn where that differs between edges, such as the view's marks. On one side of a node,
   * ends alike (the same direction, into the node or out of it, and the same `look`) may share a point; ends of two
   * kinds get points `END_GAP` apart.
   */
  readonly look?: string;
  /** The port of the source node the edge leaves from; one the node does not have counts as none. */
  readonly sourcePort?: string;
  /** The port of the target node the edge goes into. */
  readonly targetPort?: string;
}

/** A layout input: no store, no record, no accessor. The same input, order included, gives the same layout. */
export interface LayoutGraph {
  readonly nodes: readonly LayoutNode[];
  readonly edges: readonly LayoutEdge[];
}

export interface NodeBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Points from the source node's border to the target node's, bends between. `reversed` marks an edge the cycle break
 * turned to assign layers; its points still run source to target.
 */
export interface EdgePath {
  readonly points: readonly Point[];
  readonly reversed: boolean;
}

export interface GraphLayout {
  readonly nodes: ReadonlyMap<Id, NodeBox>;
  readonly edges: ReadonlyMap<EdgeId, EdgePath>;
  /** Child id to the line from its parent; only a layout that draws the hierarchy fills it. */
  readonly parents: ReadonlyMap<Id, EdgePath>;
  readonly width: number;
  readonly height: number;
}

/** The port of `ports` with that id; undefined without one. */
export const portOf = (ports: readonly NodePort[] | undefined, id: string | undefined): NodePort | undefined => (id === undefined ? undefined : ports?.find((p) => p.id === id));

/** A port's side as a number, as `endSide` gives it: 0 right, 1 bottom, 2 left, 3 top. */
export const sideOf = (p: NodePort): number => ['right', 'bottom', 'left', 'top'].indexOf(p.side);

/** How far along its side a port is, 0 to 1. */
export const shareOf = (p: NodePort): number => Math.min(1, Math.max(0, p.at ?? 0.5));

/** Where port `p` of a node in box `b` is. */
export function portPoint(b: NodeBox, p: NodePort): Point {
  const s = sideOf(p), t = shareOf(p);
  return s % 2 === 0 ? { x: s ? b.x : b.x + b.width, y: b.y + t * b.height } : { x: b.x + t * b.width, y: s === 1 ? b.y + b.height : b.y };
}

/** `points` as drawn where they end at a port: short of its middle by its circle's radius, so the arrow head shows. */
export function beforePort(points: readonly Point[]): readonly Point[] {
  const [p, q] = [points.at(-2)!, points.at(-1)!];
  return [...points.slice(0, -1), { x: q.x - 5 * Math.sign(q.x - p.x), y: q.y - 5 * Math.sign(q.y - p.y) }];
}

export const center = (b: NodeBox): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

/**
 * A right-angled path from `a`'s border to `b`'s, between the facing sides of the axis with the wider gap between the
 * boxes (across when the gaps tie), or of `axis` (`x` across) while the boxes do not overlap along it: out of the middle
 * of `a`'s side, a turn halfway along that gap, into the middle of `b`'s side. One segment when the two middles line
 * up. It knows only the two boxes, so it may cross other boxes.
 */
export function straight(a: NodeBox, b: NodeBox, axis?: 'x' | 'y'): EdgePath {
  const [p, q] = [center(a), center(b)];
  const gx = Math.max(b.x - a.x - a.width, a.x - b.x - b.width), gy = Math.max(b.y - a.y - a.height, a.y - b.y - b.height);
  const across = axis && (axis === 'x' ? gx : gy) >= 0 ? axis === 'x' : gx >= gy;
  const [k, j] = across ? (['x', 'y'] as const) : (['y', 'x'] as const);
  const size = across ? 'width' : 'height';
  const ahead = q[k] >= p[k] ? 1 : -1;
  const from = p[k] + (ahead * a[size]) / 2, to = q[k] - (ahead * b[size]) / 2, mid = (from + to) / 2;
  const at = (s: number, t: number): Point => (across ? { x: s, y: t } : { x: t, y: s });
  const points = p[j] === q[j] ? [at(from, p[j]), at(to, q[j])] : [at(from, p[j]), at(mid, p[j]), at(mid, q[j]), at(to, q[j])];
  return { points, reversed: false };
}

/** Side of a grid cell of `boxCells`, px, the factor that packs a cell's column and row into one key, and the most cells of a box in the grid. */
const CELL = 256, ROWS = 2 ** 26, MOST = 64;
const cell = (v: number) => Math.floor(v / CELL);
/** How many cells a rectangle touches; infinite where a cell's key would not be exact. */
const cellsIn = (x0: number, x1: number, y0: number, y1: number) =>
  Math.max(-x0, x1, -y0, y1) < CELL * ROWS / 2 ? (cell(x1) - cell(x0) + 1) * (cell(y1) - cell(y0) + 1) : Infinity;

/**
 * The most steps, each a look at one box, line, or cell, that `direct` and `bundle` each spend on finding room in one
 * layout. Crowded lines cost the square of their number and more, so what is left past it keeps its plain path.
 */
const WORK = 1_000_000;

/**
 * Finds boxes by the cells of a square grid they touch; an interval index on one axis would answer a whole column of a
 * grid of nodes. A box of more than `MOST` cells is looked at each time, and a rectangle of more cells than there are
 * boxes looks at every box. The result calls `see` once for each box that may touch the rectangle and gives the steps
 * it took.
 */
export function boxCells(boxes: readonly NodeBox[]): (x0: number, x1: number, y0: number, y1: number, see: (i: number) => void) => number {
  const cells = new Map<number, number[]>(), wide: number[] = [];
  boxes.forEach((b, n) => {
    const [x1, y1] = [b.x + b.width, b.y + b.height];
    if (!(cellsIn(b.x, x1, b.y, y1) <= MOST)) { wide.push(n); return; }
    for (let i = cell(b.x); i <= cell(x1); i++) for (let j = cell(b.y); j <= cell(y1); j++) {
      const list = cells.get(i * ROWS + j);
      if (list) list.push(n); else cells.set(i * ROWS + j, [n]);
    }
  });
  return (x0, x1, y0, y1, see) => {
    const count = cellsIn(x0, x1, y0, y1);
    if (!(count <= boxes.length)) { for (let n = 0; n < boxes.length; n++) see(n); return boxes.length; }
    wide.forEach(see);
    let steps = count + wide.length;
    const [i0, i1, j0, j1] = [cell(x0), cell(x1), cell(y0), cell(y1)];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const n of cells.get(i * ROWS + j) ?? []) {
      steps++;
      // A box in several cells counts in the first one that the rectangle shares with it.
      if (i === Math.max(cell(boxes[n]!.x), i0) && j === Math.max(cell(boxes[n]!.y), j0)) see(n);
    }
    return steps;
  };
}

/**
 * Paths between boxes that stay where they are, such as nodes a server placed: `straight`'s, or where that one passes
 * through another box the first of these that passes through none, else the one that passes through the fewest. Along
 * the other axis; past both boxes on one side; out of a facing side, along beside one of the two boxes, and into the
 * facing side of the other. It looks no farther, so between crowded boxes a path may still pass through one
 * (`orthogonal` searches the whole way). Ends and lines then keep apart (`apart`, `bundle`).
 */
export function direct(nodes: ReadonlyMap<Id, NodeBox>, edges: readonly LayoutEdge[], loop: (b: NodeBox) => EdgePath): Map<EdgeId, EdgePath> {
  const boxes = [...nodes.values()], near = boxCells(boxes);
  let work = WORK;
  /** How many boxes but `a` and `b` the path's segments pass through the inside of, and `a` and `b` by a middle one. */
  const hits = (p: readonly Point[], a: NodeBox, b: NodeBox) => {
    let n = 0;
    for (let k = 1; k < p.length; k++) {
      const [u, v] = [p[k - 1]!, p[k]!], x0 = Math.min(u.x, v.x), x1 = Math.max(u.x, v.x), y0 = Math.min(u.y, v.y), y1 = Math.max(u.y, v.y);
      work -= near(x0, x1, y0, y1, (i) => {
        const c = boxes[i]!;
        if (c.x < x1 && x0 < c.x + c.width && c.y < y1 && y0 < c.y + c.height && !(k === 1 && c === a) && !(k === p.length - 1 && c === b)) n++;
      });
    }
    return n;
  };
  function* others(a: NodeBox, b: NodeBox): Generator<Point[]> {
    for (const axis of ['y', 'x'] as const) yield [...straight(a, b, axis).points];
    const [p, q] = [center(a), center(b)];
    for (const [c, s, size, long] of [['y', 'x', 'height', 'width'], ['x', 'y', 'width', 'height']] as const) {
      const at = (t: number, v: number): Point => (c === 'y' ? { x: v, y: t } : { x: t, y: v });
      const far = (o: NodeBox) => o[c] + o[size];
      for (const [t, u, v] of [[Math.max(far(a), far(b)) + STUB, far(a), far(b)], [Math.min(a[c], b[c]) - STUB, a[c], b[c]]] as const) yield [at(u, p[s]), at(t, p[s]), at(t, q[s]), at(v, q[s])];
      const ahead = q[c] >= p[c] ? 1 : -1, from = ahead > 0 ? far(a) : a[c], to = ahead > 0 ? b[c] : far(b);
      if ((to - from) * ahead < 2 * STUB) continue;
      for (const o of [b, a]) for (const v of [o[s] - STUB, o[s] + o[long] + STUB]) yield [at(from, p[s]), at(from + ahead * STUB, p[s]), at(from + ahead * STUB, v), at(to - ahead * STUB, v), at(to - ahead * STUB, q[s]), at(to, q[s])];
    }
  }
  const out = new Map<EdgeId, EdgePath>();
  for (const e of edges) {
    const a = nodes.get(e.source)!, b = nodes.get(e.target)!;
    if (e.source === e.target) { out.set(e.id, loop(a)); continue; }
    let points = straight(a, b).points, least = work > 0 ? hits(points, a, b) : 0;
    if (least) for (const p of others(a, b)) {
      const n = hits(p, a, b);
      if (n < least) { least = n; points = p; }
      if (!n || work <= 0) break;
    }
    out.set(e.id, { points, reversed: false });
  }
  apart(nodes, edges, out);
  bundle(nodes, edges, out);
  return out;
}

/**
 * Each node's parent index, -1 for a root: a `parent` that is missing, not a node, or the node itself gives a root, and
 * so does a cycle of parents, every node on it (as `readGraph` reads the hierarchy).
 */
export function parentsOf(graph: LayoutGraph, index: ReadonlyMap<Id, number>): Int32Array {
  const up = Int32Array.from(graph.nodes, (node, v) => {
    const p = node.parent === undefined ? undefined : index.get(node.parent);
    return p === undefined || p === v ? -1 : p;
  });
  const state = new Uint8Array(up.length); // 0 new, 1 on the walk up, 2 done
  for (let s = 0; s < up.length; s++) {
    const path: number[] = [];
    let v = s;
    for (; v >= 0 && !state[v]; v = up[v]!) { state[v] = 1; path.push(v); }
    if (v >= 0 && state[v] === 1) for (const w of path.slice(path.indexOf(v))) up[w] = -1;
    for (const w of path) state[w] = 2;
  }
  return up;
}

/** The least space between two end points of different kinds on one node side, px: the 8 px arrowhead and 4 px to spare. */
export const END_GAP = 12;

/**
 * The least length of a path's last segment after a turn, px, where the room allows: the 8 px arrowhead and as much line
 * before it, so the head does not cover the turn.
 */
export const STUB = 16;

/** The least space between a line and a box it passes, and between two lines where the room allows, px. */
export const CLEAR = 8;

/**
 * `count` points along a side from `lo` to `hi`: around its middle `END_GAP` apart, closer where the side is too short,
 * kept a quarter of the side (at most 12 px, a card's corner) in from each end.
 */
export function spread(lo: number, hi: number, count: number): number[] {
  const mid = (lo + hi) / 2;
  if (count < 2) return [mid];
  const step = Math.min(END_GAP, Math.max(0, hi - lo - 2 * Math.min(12, (hi - lo) / 4)) / (count - 1));
  return Array.from({ length: count }, (_, i) => mid + (i - (count - 1) / 2) * step);
}

/**
 * The side of box `b` a path end `p` is on, 0 right, 1 bottom, 2 left, 3 top, when its first segment to `q` leaves
 * across that side; -1 for an end off the border or running along it.
 */
export function endSide(b: NodeBox, p: Point, q: Point): number {
  const side = p.y === q.y && p.x !== q.x ? (p.x === b.x ? 2 : p.x === b.x + b.width ? 0 : -1) : p.x === q.x && p.y !== q.y ? (p.y === b.y ? 3 : p.y === b.y + b.height ? 1 : -1) : -1;
  return side < 0 || (side % 2 === 0 ? p.y < b.y || p.y > b.y + b.height : p.x < b.x || p.x > b.x + b.width) ? -1 : side;
}

/**
 * Moves path ends so that on each side of a node only ends alike share a point (`LayoutEdge.look`). On a side where two
 * ends of different kinds are closer than `END_GAP`, each kind gets one point (`spread`), in the order of where its
 * edges go after their first turn; an end moves along the side with the point after it, or with a jog where the path
 * runs on straight. A side whose kinds are already as far apart as `spread` would put them keeps its points. An end
 * that is not on its box's border, or whose first segment runs along the side, stays.
 */
export function apart(nodes: ReadonlyMap<Id, NodeBox>, edges: readonly LayoutEdge[], paths: Map<EdgeId, EdgePath>): void {
  interface End { readonly e: LayoutEdge; readonly last: boolean; readonly key: string; readonly at: number; readonly other: number }
  // The sides that hold more than one kind of end: by node and side the first kind seen there (2 * look + 1 out,
  // 2 * look + 2 in), -1 once a second shows up.
  const slot = new Map<Id, number>(), code = new Map<string | undefined, number>(), first: number[] = [];
  let mixed = false;
  for (const e of edges) {
    const pts = paths.get(e.id)?.points;
    // A self loop's ends keep the loop's own spacing (`selfLoop`).
    if (!pts || pts.length < 2 || e.source === e.target) continue;
    let c = code.get(e.look);
    if (c === undefined) code.set(e.look, (c = code.size));
    for (let k = 0; k < 2; k++) {
      const id = k ? e.target : e.source, b = nodes.get(id), n = pts.length;
      const side = b ? endSide(b, pts[k ? n - 1 : 0]!, pts[k ? n - 2 : 1]!) : -1;
      if (side < 0) continue;
      let at = slot.get(id);
      if (at === undefined) { slot.set(id, (at = first.length)); first.push(0, 0, 0, 0); }
      const f = first[at + side]!, kind = 2 * c + 1 + k;
      if (!f) first[at + side] = kind;
      else if (f > 0 && f !== kind) { first[at + side] = -1; mixed = true; }
    }
  }
  if (!mixed) return;
  const sides = new Map<NodeBox, End[][]>();
  for (const e of edges) {
    const pts = paths.get(e.id)?.points;
    if (!pts || pts.length < 2 || e.source === e.target) continue;
    for (let k = 0; k < 2; k++) {
      const id = k ? e.target : e.source, b = nodes.get(id), at = slot.get(id), n = pts.length, last = k === 1;
      const [p, q, r] = last ? [pts[n - 1]!, pts[n - 2]!, pts[n - 3]] : [pts[0]!, pts[1]!, pts[2]];
      const side = b && at !== undefined ? endSide(b, p, q) : -1;
      if (side < 0 || first[at! + side] !== -1) continue;
      let s = sides.get(b!);
      if (!s) sides.set(b!, (s = [[], [], [], []]));
      const along = side % 2 === 0 ? 'y' : 'x';
      s[side]!.push({ e, last, key: (last ? 'i' : 'o') + (e.look ?? ''), at: p[along], other: (r ?? q)[along] });
    }
  }
  const shift = new Map<EdgeId, [number, number]>();
  for (const [b, all] of sides) all.forEach((ends, side) => {
    const groups = new Map<string, End[]>();
    for (const m of ends) groups.set(m.key, [...(groups.get(m.key) ?? []), m]);
    if (groups.size < 2) return;
    const at = side % 2 === 0 ? spread(b.y, b.y + b.height, groups.size) : spread(b.x, b.x + b.width, groups.size);
    // Apart as far as the side allows already.
    if (!ends.some((m, i) => ends.some((n, j) => j > i && m.key !== n.key && Math.abs(m.at - n.at) < at[1]! - at[0]! - 1e-9))) return;
    const mean = (g: End[]) => g.reduce((s, m) => s + m.other, 0) / g.length;
    const order = [...groups.values()].sort((g, h) => mean(g) - mean(h));
    order.forEach((g, k) => { for (const m of g) { const d = shift.get(m.e.id) ?? [0, 0]; d[m.last ? 1 : 0] = at[k]! - m.at; shift.set(m.e.id, d); } });
  });
  for (const e of edges) {
    const d = shift.get(e.id);
    if (!d) continue;
    const path = paths.get(e.id)!;
    let pts = path.points.slice();
    for (const last of [false, true]) {
      const dv = d[last ? 1 : 0]!;
      if (!dv) continue;
      if (last) pts.reverse();
      const [p, q] = [pts[0]!, pts[1]!];
      const along = p.y === q.y ? 'y' : 'x', across = along === 'y' ? 'x' : 'y';
      const move = (o: Point): Point => ({ ...o, [along]: o[along] + dv });
      if (pts.length === 2) {
        const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
        pts = [move(p), move(m), m, q];
      } else pts = [move(p), move(q), ...(q[across] === pts[2]![across] ? [] : [q]), ...pts.slice(2)];
      if (last) pts.reverse();
    }
    paths.set(e.id, { points: pts, reversed: path.reversed });
  }
}

/** How far `bundle` moves a line, px: a layouts' default layer gap. */
const REACH = 48;

/**
 * Right-angled paths whose inner segments keep off each other and off boxes, where the room allows. Two segments are
 * alike when they run the same way and their edges share a source or a target; alike ones that would run closer than
 * `CLEAR` go on one line and part again where their edges do, at least `STUB` before the arrowhead's end. A segment that runs
 * closer than `CLEAR` to one not alike, or to a box, goes to the nearest free place within `REACH`: `CLEAR` from the
 * others, else half of that; with no such place it stays. It stays between the boxes on either side of it, or, inside
 * one of `walls` (containers, each with its header), within that one's border, and does not pass the far end of a
 * segment next to it. First and last segments stay, so ends keep their points (`apart`). Horizontal segments move
 * first, then vertical ones. No box moves and no gap grows. Past `WORK` the lines left, the
 * shortest, stay.
 */
export function bundle(nodes: ReadonlyMap<Id, NodeBox>, edges: readonly LayoutEdge[], paths: Map<EdgeId, EdgePath>, walls: ReadonlyMap<Id, NodeBox> = new Map()): void {
  const list = edges.filter((e) => e.source !== e.target && (paths.get(e.id)?.points.length ?? 0) > 3);
  if (!list.length) return;
  const drawn = edges.filter((e) => e.source !== e.target && paths.has(e.id));
  const pts = drawn.map((e) => trim(paths.get(e.id)!.points));
  const boxes = [...[...nodes].map(([id, b]) => ({ b, wall: walls.has(id) })), ...[...walls.values()].map((b) => ({ b, wall: false }))];
  const around = boxCells(boxes.map(({ b }) => b)), moved = new Set<number>();
  let work = WORK;
  for (const [c, s, size, long] of [['y', 'x', 'height', 'width'], ['x', 'y', 'width', 'height']] as const) {
    interface Line { readonly e: number; readonly k: number; at: number; readonly a: number; readonly b: number; readonly dir: number }
    const inner: Line[] = [], placed = new Map<number, Line[]>();
    const put = (l: Line) => { const k = Math.floor(l.at / CLEAR), at = placed.get(k); if (at) at.push(l); else placed.set(k, [l]); };
    pts.forEach((p, e) => {
      for (let k = 0; k + 1 < p.length; k++) {
        const [u, v] = [p[k]!, p[k + 1]!];
        if (u[c] !== v[c]) continue;
        const l = { e, k, at: u[c], a: Math.min(u[s], v[s]), b: Math.max(u[s], v[s]), dir: Math.sign(v[s] - u[s]) };
        if (k && k + 2 < p.length) inner.push(l); else put(l);
      }
    });
    inner.sort((p, q) => q.b - q.a - (p.b - p.a) || p.at - q.at);
    for (const l of inner) {
      if (work <= 0) break;
      const p = pts[l.e]!, { source, target } = drawn[l.e]!;
      const alike = (o: Line) => o.dir === l.dir && (drawn[o.e]!.source === source || drawn[o.e]!.target === target);
      const near: Line[] = [];
      for (let k = -REACH / CLEAR - 1; k <= REACH / CLEAR + 1; k++) {
        const lines = placed.get(Math.floor(l.at / CLEAR) + k) ?? [];
        work -= lines.length;
        for (const o of lines) if (o.a < l.b && l.a < o.b) near.push(o);
      }
      const free = (v: number, d: number) => (work -= near.length) > 0 && !near.some((o) => Math.abs(o.at - v) < d && !(o.at === v && alike(o)));
      // The room between the boxes on either side.
      let lo = l.at - REACH, hi = l.at + REACH;
      const side = (i: number) => {
        const { b, wall } = boxes[i]!, from = b[c], to = from + b[size];
        if (b[s] >= l.b || b[s] + b[long] <= l.a) return;
        if (from < l.at && l.at < to) { if (wall) { lo = Math.max(lo, from); hi = Math.min(hi, to); } }
        else if (to <= l.at) lo = Math.max(lo, to);
        else hi = Math.min(hi, from);
      };
      work -= c === 'y' ? around(l.a, l.b, lo, hi, side) : around(lo, hi, l.a, l.b, side);
      const off = Math.min(CLEAR, (hi - lo) / 3);
      lo += off;
      hi -= off;
      // `STUB` before the arrowhead, taken from the room when the path has less.
      for (const [q, least] of [[p[l.k - 1]!, l.k === 1 ? END_GAP : CLEAR], [p[l.k + 2]!, l.k + 3 === p.length ? STUB : CLEAR]] as const) {
        const d = q[c] - l.at, full = least === STUB && (d < 0 ? q[c] + STUB <= hi : q[c] - STUB >= lo), keep = full ? STUB : Math.min(least, Math.abs(d));
        if (d < 0) lo = Math.max(lo, q[c] + keep); else hi = Math.min(hi, q[c] - keep);
      }
      let to = l.at;
      if (lo <= hi) {
        const want = Math.min(Math.max(l.at, lo), hi);
        const places = [...near.filter((o) => alike(o) && Math.abs(o.at - l.at) < CLEAR).map((o) => o.at), want];
        for (const o of near) for (const d of [CLEAR, CLEAR / 2]) places.push(o.at - d, o.at + d);
        const open = [...new Set(places)].filter((v) => v >= lo && v <= hi).sort((u, v) => Math.abs(u - want) - Math.abs(v - want));
        const joined = open.find((v) => free(v, CLEAR) && near.some((o) => o.at === v && alike(o)));
        to = joined ?? open.find((v) => free(v, CLEAR)) ?? open.find((v) => free(v, CLEAR / 2)) ?? want;
      }
      if (to !== l.at) {
        l.at = to;
        p[l.k] = { ...p[l.k]!, [c]: to };
        p[l.k + 1] = { ...p[l.k + 1]!, [c]: to };
        moved.add(l.e);
      }
      put(l);
    }
  }
  for (const e of moved) paths.set(drawn[e]!.id, { points: trim(pts[e]!), reversed: paths.get(drawn[e]!.id)!.reversed });
}

/** `points` less repeated points and each point on the line through its two neighbors. */
export function trim(points: readonly Point[]): Point[] {
  const p = points.filter((q, i) => !i || q.x !== points[i - 1]!.x || q.y !== points[i - 1]!.y);
  return p.filter((q, i) => !i || i === p.length - 1 || !((p[i - 1]!.x === q.x && q.x === p[i + 1]!.x) || (p[i - 1]!.y === q.y && q.y === p[i + 1]!.y)));
}
