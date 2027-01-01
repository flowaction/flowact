import type { Id } from '@flowact/data';
import type { EdgeId, Point } from './contract.ts';
import { boxCells, bundle, endSide, portOf, portPoint, sideOf, straight, STUB, trim, type EdgePath, type GraphLayout, type LayoutEdge, type LayoutGraph, type NodeBox, type NodePort } from './layout.ts';

/** An end of a path: a point on a box's border and the side it leaves by, as `endSide` numbers them. */
interface Out extends Point { readonly d: number }

const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
/**
 * A bend costs as much as this much length, px, as in `orthogonal`; a box passed through costs more than any detour,
 * and one of the path's own two more than others.
 */
const BEND = 32, THROUGH = 1e6, OWN = 1e9;
/** The paths in reach of a graph that are checked against its boxes, each a look at every segment. */
const TRIES = 24;

const step = (p: Out, by: number): Point => ({ x: p.x + DX[p.d]! * by, y: p.y + DY[p.d]! * by });

/** `points` without repeats and straight joints, or null when a segment turns back on the one before it. */
function clean(points: readonly Point[]): Point[] | null {
  const p = points.filter((q, i) => !i || q.x !== points[i - 1]!.x || q.y !== points[i - 1]!.y);
  for (let k = 2; k < p.length; k++) {
    const [a, b, c] = [p[k - 2]!, p[k - 1]!, p[k]!];
    if ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0) return null;
  }
  return trim(p).map(({ x, y }) => ({ x, y }));
}

const lengthOf = (p: readonly Point[]): number => p.reduce((n, q, k) => (k ? n + Math.abs(q.x - p[k - 1]!.x) + Math.abs(q.y - p[k - 1]!.y) : 0), 0);

/** How many of `boxes` the inside of path `p` passes through. */
function through(p: readonly Point[], boxes: Iterable<NodeBox>): number {
  let n = 0;
  for (const b of boxes) {
    for (let k = 1; k < p.length; k++) {
      const [u, v] = [p[k - 1]!, p[k]!];
      if (Math.min(u.x, v.x) < b.x + b.width && Math.max(u.x, v.x) > b.x && Math.min(u.y, v.y) < b.y + b.height && Math.max(u.y, v.y) > b.y) { n++; break; }
    }
  }
  return n;
}

/**
 * The right-angled path from `from` on box `a` to `to` on box `b` that passes through the fewest boxes, then is the
 * shortest with a bend counting as 32 px: `STUB` straight out of each end, less where two facing ends are closer, and
 * between them along the lines halfway between the boxes, around them, or at `lines`. `hits` counts the other boxes a
 * path passes through.
 */
function join(a: NodeBox, from: Out, b: NodeBox, to: Out, hits: (p: readonly Point[]) => number = () => 0, lines: readonly [readonly number[], readonly number[]] = [[], []]): Point[] {
  const gap = (to.x - from.x) * DX[from.d]! + (to.y - from.y) * DY[from.d]!;
  const out = to.d === (from.d ^ 2) && gap > 0 ? Math.min(STUB, gap / 2) : STUB;
  const [s, t] = [step(from, out), step(to, out)];
  const at = (k: 'x' | 'y', size: 'width' | 'height', more: readonly number[]): number[] => {
    const [a0, a1, b0, b1] = [a[k], a[k] + a[size], b[k], b[k] + b[size]];
    const gaps = a1 < b0 ? [(a1 + b0) / 2] : b1 < a0 ? [(b1 + a0) / 2] : [];
    return [...new Set([...more, ...gaps, (s[k] + t[k]) / 2, a0 - STUB, a1 + STUB, b0 - STUB, b1 + STUB])];
  };
  const X = at('x', 'width', lines[0]), Y = at('y', 'height', lines[1]);
  const tries: { p: Point[]; cost: number }[] = [];
  const add = (...mid: Point[]): void => {
    const p = clean([from, s, ...mid, t, to]);
    if (p) tries.push({ p, cost: lengthOf(p) + BEND * (p.length - 2) + OWN * through(p, a === b ? [a] : [a, b]) });
  };
  if (s.x === t.x || s.y === t.y) add();
  add({ x: t.x, y: s.y });
  add({ x: s.x, y: t.y });
  for (const x of X) add({ x, y: s.y }, { x, y: t.y });
  for (const y of Y) add({ x: s.x, y }, { x: t.x, y });
  for (const x of X) for (const y of Y) {
    add({ x: s.x, y }, { x, y }, { x, y: t.y });
    add({ x, y: s.y }, { x, y }, { x: t.x, y });
  }
  tries.sort((p, q) => p.cost - q.cost);
  let best: { p: Point[]; cost: number } | undefined;
  for (const { p, cost } of tries.slice(0, TRIES)) {
    if (best && cost >= best.cost) break;
    const all = cost + THROUGH * hits(p);
    if (!best || all < best.cost) best = { p, cost: all };
  }
  // With every candidate turning back, which two ends on one point can cause, the ends are joined as they are.
  return best?.p ?? [from, s, { x: s.x, y: t.y }, t, to].map(({ x, y }) => ({ x, y }));
}

const outOf = (b: NodeBox, p: NodePort): Out => ({ ...portPoint(b, p), d: sideOf(p) });
/** The end of `points` at box `b` as it is, for an end without a port; a free-standing one leaves by the nearest side. */
function endOf(b: NodeBox, points: readonly Point[], last: boolean): Out {
  const [p, q] = last ? [points.at(-1)!, points.at(-2)!] : [points[0]!, points[1]!], d = endSide(b, p, q);
  return { ...p, d: d >= 0 ? d : Math.abs(q.x - p.x) >= Math.abs(q.y - p.y) ? (q.x >= p.x ? 0 : 2) : q.y >= p.y ? 1 : 3 };
}

/** The path between two boxes alone, each end at its port where it has one, as the view draws it while a node moves. */
export function portPath(a: NodeBox, pa: NodePort | undefined, b: NodeBox, pb: NodePort | undefined): Point[] {
  const plain = straight(a, b).points;
  return join(a, pa ? outOf(a, pa) : endOf(a, plain, false), b, pb ? outOf(b, pb) : endOf(b, plain, true));
}

/**
 * Leads the start of a long path (more than one turn across) from `from` to where it first turned, around its box `b`;
 * the rest stays. `points` runs from the box.
 */
function lead(b: NodeBox, from: Out, points: readonly Point[]): Point[] {
  const [p, q, ...rest] = points as [Point, Point, ...Point[]], d = endSide(b, p, q);
  if (d < 0 || (p.x === from.x && p.y === from.y && d === from.d)) return [...points];
  // The line of the first turn runs along the side the path left by.
  const k = d % 2 === 0 ? 'x' : 'y', j = k === 'x' ? 'y' : 'x', size = j === 'x' ? 'width' : 'height';
  const on = (v: number): Point => (k === 'x' ? { x: q.x, y: v } : { x: v, y: q.y });
  if (d === from.d) return [from, on(from[j]), ...rest];
  const s = step(from, STUB);
  if (d !== (from.d ^ 2)) return [from, s, on(s[j]), ...rest];
  const sides = [b[j] - STUB, b[j] + b[size] + STUB].sort((u, v) => Math.abs(u - rest[0]![j]) - Math.abs(v - rest[0]![j]));
  return [from, s, k === 'x' ? { x: s.x, y: sides[0]! } : { x: sides[0]!, y: s.y }, on(sides[0]!), ...rest];
}

/**
 * Moves the ends of `paths` to their ports. An end already at its port stays, so paths a layout drew for its ports are
 * kept. Any other is drawn anew between its two ends (`join`), around `solid` boxes where it can, or keeps its way past
 * the first turn (`lead`) where that is as good. With `tidy` the lines that came too close then
 * keep apart as `bundle` does it, where lines of different ports never join.
 */
export function routePorts(boxes: ReadonlyMap<Id, NodeBox>, portsOf: (id: Id) => readonly NodePort[] | undefined, edges: readonly LayoutEdge[], paths: Map<EdgeId, EdgePath>, solid: readonly NodeBox[], tidy: boolean): void {
  const near = boxCells(solid);
  let changed = false;
  for (const e of edges) {
    const path = paths.get(e.id), a = boxes.get(e.source), b = boxes.get(e.target);
    const pa = portOf(portsOf(e.source), e.sourcePort), pb = portOf(portsOf(e.target), e.targetPort);
    if (!path || !a || !b || (!pa && !pb)) continue;
    const old = path.points, from = pa ? outOf(a, pa) : endOf(a, old, false), to = pb ? outOf(b, pb) : endOf(b, old, true);
    const there = (o: Out, box: NodeBox, last: boolean): boolean => {
      const q = endOf(box, old, last);
      return Math.abs(q.x - o.x) < 1 && Math.abs(q.y - o.y) < 1 && q.d === o.d;
    };
    if (there(from, a, false) && there(to, b, true)) continue;
    changed = true;
    const hits = (p: readonly Point[]): number => {
      const met = new Set<NodeBox>();
      for (let k = 1; k < p.length; k++) {
        const [u, v] = [p[k - 1]!, p[k]!];
        near(Math.min(u.x, v.x), Math.max(u.x, v.x), Math.min(u.y, v.y), Math.max(u.y, v.y), (i) => void met.add(solid[i]!));
      }
      met.delete(a);
      met.delete(b);
      return through(p, met);
    };
    const short = trim(old);
    const cost = (p: readonly Point[]): number => THROUGH * hits(p) + lengthOf(p) + BEND * p.length;
    const mid = short.length === 4 ? short[1]! : undefined, across = mid && mid.y === short[2]!.y;
    let points = join(a, from, b, to, hits, mid ? (across ? [[], [mid.y]] : [[mid.x], []]) : undefined);
    const long = e.source !== e.target && short.length > 4 && clean(lead(b, to, lead(a, from, short).reverse()).reverse());
    if (long && cost(long) <= cost(points)) points = long;
    paths.set(e.id, { points, reversed: path.reversed });
  }
  if (!changed || !tidy) return;
  const key = (id: Id, port: string | undefined) => JSON.stringify([id, port]);
  bundle(boxes, edges.filter((e) => e.source !== e.target).map((e) => ({ id: e.id, source: key(e.source, e.sourcePort), target: key(e.target, e.targetPort) })), paths);
}

/** The size of what `boxes` and `paths` cover, counted from `min(0, least coordinate)`, and that corner. */
export function extent(boxes: Iterable<NodeBox>, paths: Iterable<EdgePath>): { x: number; y: number; width: number; height: number } {
  let [x0, y0, x1, y1] = [0, 0, 0, 0];
  const reach = (x: number, y: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const b of boxes) { reach(b.x, b.y); reach(b.x + b.width, b.y + b.height); }
  for (const p of paths) for (const q of p.points) reach(q.x, q.y);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/**
 * `layout` with the ends of its edges at the ports `graph` names: `LayoutNode.ports`, `LayoutEdge.sourcePort` and
 * `targetPort`. Works on the result of `tree`, `layered` or any other layout, and keeps its boxes. `layered` and
 * `orthogonal` know the ports themselves, and edges that are at them already keep their paths. A graph view does this to
 * every layout it draws.
 */
export function attachPorts(graph: LayoutGraph, layout: GraphLayout): GraphLayout {
  const ports = new Map(graph.nodes.map((n) => [n.id, n.ports]));
  // A box drawn around its children is no obstacle to the edges inside it.
  const shells = new Set<NodeBox>();
  for (const n of graph.nodes) {
    const p = n.parent === undefined ? undefined : layout.nodes.get(n.parent), c = layout.nodes.get(n.id);
    if (p && c && p !== c && p.x <= c.x && p.y <= c.y && p.x + p.width >= c.x + c.width && p.y + p.height >= c.y + c.height) shells.add(p);
  }
  const edges = new Map(layout.edges);
  routePorts(layout.nodes, (id) => ports.get(id), graph.edges, edges, [...layout.nodes.values()].filter((b) => !shells.has(b)), !shells.size);
  const { width, height } = extent(layout.nodes.values(), edges.values());
  return { ...layout, edges, width, height };
}
