// Tree layout after Reingold, Tilford 1981 (subtrees packed by their contours, a parent centered over
// its first and last child) and Walker 1990 (any number of children).
import type { Id } from '@flowact/data';
import type { EdgeId } from './contract.ts';
import { selfLoop } from './layered.ts';
import { parentsOf, straight, type EdgePath, type GraphLayout, type LayoutGraph, type NodeBox } from './layout.ts';

export interface TreeOptions {
  /** `'down'` puts children below their parent, `'right'` to its right, `'radial'` each depth on a ring around its root. Default `'down'`. */
  readonly direction?: 'down' | 'right' | 'radial';
  /** Least space between two nodes of one depth, px. Default 24. */
  readonly nodeGap?: number;
  /** Least space between two depths, px. Default 48. */
  readonly layerGap?: number;
  /** Asked for each child of a root: `true` grows that branch on the root's other side, up or left. Not used by `'radial'`. */
  readonly opposite?: (id: Id) => boolean;
  /**
   * Asked for each child: a side puts it beside its parent's stem on that side (`'before'` left or up), one depth below
   * the parent, and the parent's other children one depth further.
   */
  readonly beside?: (id: Id) => 'before' | 'after' | undefined;
}

/**
 * A subtree's left and right extent at each depth below its root, deepest first: depth `t` of `n` sits at `n - 1 - t`,
 * so a parent pushes its own depth in O(1). A stored value plus `dx` is the offset from the subtree root's center.
 */
interface Contour { lo: number[]; hi: number[]; dx: number }

/** Merges `k`, its root at `x` in `u`'s frame, into `u`; both start at the same depth. The longer keeps its arrays. */
function merge(u: Contour, k: Contour, x: number): void {
  let lo = k.lo, hi = k.hi, d = k.dx + x;
  if (k.lo.length > u.lo.length) {
    [lo, hi, d] = [u.lo, u.hi, u.dx];
    u.lo = k.lo; u.hi = k.hi; u.dx = k.dx + x;
  }
  const nu = u.lo.length, n = lo.length;
  for (let j = 0; j < n; j++) {
    const i = nu - 1 - j, s = n - 1 - j;
    u.lo[i] = Math.min(u.lo[i]!, lo[s]! + d - u.dx);
    u.hi[i] = Math.max(u.hi[i]!, hi[s]! + d - u.dx);
  }
}

/** Where `k`'s root goes in `u`'s frame: the nearest offset past `u` on side `sign` that keeps `gap` at every shared depth. */
function shift(u: Contour, k: Contour, sign: 1 | -1, gap: number): number {
  const nu = u.lo.length, nk = k.lo.length;
  let x = sign * -Infinity;
  for (let j = 0; j < Math.min(nu, nk); j++) {
    const i = nu - 1 - j, s = nk - 1 - j;
    x = sign > 0 ? Math.max(x, u.hi[i]! + u.dx + gap - k.lo[s]! - k.dx) : Math.min(x, u.lo[i]! + u.dx - gap - k.hi[s]! - k.dx);
  }
  return x;
}

/**
 * Tidy tree layout of the `parent` hierarchy. Siblings are packed left to right as close
 * as their subtrees' contours allow at every depth, and a parent is centered over its first and last child. Depths are
 * layers as in `layered`: a layer is as thick as its thickest node and nodes are centered in it. A node whose `parent`
 * is missing, not a node, or itself is a root; each root's tree sits next to the last, in input order. The nodes on
 * a cycle of parents are roots, as in `readGraph`. Edges do not place nodes: each is
 * `straight`'s right-angled path between its ends' borders, between the sides facing along the depth axis where the
 * boxes do not overlap along it (`layered`'s loop for a self loop). `parents` holds the same
 * path from every parent to each child. `'radial'` puts the root at the center and each depth on a ring wide enough that the
 * circles around two boxes of one ring keep `nodeGap`. A node whose `fixed` has two finite values keeps that corner and is
 * left out of the trees, its children becoming roots; if a laid out box overlaps a fixed one, all laid out boxes move
 * along the depth axis to start `layerGap` past the farthest fixed box. Throws `RangeError` like `layered`.
 */
export function tree(graph: LayoutGraph, options: TreeOptions = {}): GraphLayout {
  const { direction = 'down', nodeGap = 24, layerGap = 48, opposite, beside } = options;
  const length = (v: number, what: string) => {
    if (!(Number.isFinite(v) && v >= 0)) throw new RangeError(`tree: ${what} must be a finite number of 0 or more, got ${v}`);
  };
  length(nodeGap, 'nodeGap');
  length(layerGap, 'layerGap');
  const n = graph.nodes.length;
  const index = new Map<Id, number>();
  graph.nodes.forEach((node, i) => {
    if (index.has(node.id)) throw new RangeError(`tree: duplicate node id ${String(node.id)}`);
    index.set(node.id, i);
    length(node.width, `node ${String(node.id)} size`);
    length(node.height, `node ${String(node.id)} size`);
  });
  const seen = new Set<EdgeId>();
  const ends = graph.edges.map((e) => {
    if (seen.has(e.id)) throw new RangeError(`tree: duplicate edge id ${e.id}`);
    seen.add(e.id);
    const a = index.get(e.source), b = index.get(e.target);
    if (a === undefined || b === undefined) throw new RangeError(`tree: edge ${e.id} has an end that is not a node`);
    return [a, b] as const;
  });
  const fixed = graph.nodes.map(({ fixed: p }) => (p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : undefined));
  const radial = direction === 'radial', right = direction === 'right';

  const up = parentsOf(graph, index);

  const across = Float64Array.from(graph.nodes, (node) => (radial ? Math.hypot(node.width, node.height) : right ? node.height : node.width));
  const along = Float64Array.from(graph.nodes, (node, v) => (radial ? across[v]! : right ? node.width : node.height));
  const kids: number[][] = Array.from({ length: n }, () => []);
  const roots: number[] = [];
  for (let v = 0; v < n; v++) {
    if (fixed[v]) continue;
    const p = up[v]!;
    if (p >= 0 && !fixed[p]) kids[p]!.push(v); else roots.push(v);
  }
  // Each tree's nodes, parents before children, one tree after another.
  const order: number[] = [];
  for (const r of roots) for (let q = order.push(r) - 1; q < order.length; q++) for (const c of kids[order[q]!]!) order.push(c);

  const rel = new Float64Array(n), step = new Uint8Array(n), flip = new Uint8Array(n);
  const contours: Contour[] = new Array(n);
  const lay = (v: number, children: readonly number[]): Contour => {
    const half = across[v]! / 2;
    const regular: number[] = [], before: number[] = [], after: number[] = [];
    for (const c of children) {
      const side = beside?.(graph.nodes[c]!.id);
      (side === 'before' ? before : side === 'after' ? after : regular).push(c);
    }
    const stem = before.length + after.length > 0;
    let u: Contour | undefined;
    for (const c of regular) {
      step[c] = stem ? 2 : 1;
      if (!u) { u = contours[c]!; rel[c] = 0; continue; }
      // Each offset taken up to a whole px, so a node gap or size that halves to a half px leaves no line on one.
      rel[c] = Math.ceil(shift(u, contours[c]!, 1, nodeGap));
      merge(u, contours[c]!, rel[c]!);
    }
    if (u) {
      // Rounded, so a parent over children a whole px apart stays on a whole px: a line from its middle is drawn sharp.
      const mid = Math.round((rel[regular[0]!]! + rel[regular.at(-1)!]!) / 2);
      for (const c of regular) rel[c]! -= mid;
      u.dx -= mid;
    }
    if (stem) {
      // The stem's depth below the parent reserves half a gap each side of the stem; lo > hi so each side sees its own.
      if (u) { u.lo.push(nodeGap / 2 - u.dx); u.hi.push(-nodeGap / 2 - u.dx); } else u = { lo: [nodeGap / 2], hi: [-nodeGap / 2], dx: 0 };
      for (const [side, sign] of [[after, 1], [before, -1]] as const) {
        for (const c of side) {
          step[c] = 1;
          rel[c] = sign > 0 ? Math.ceil(shift(u, contours[c]!, sign, nodeGap)) : Math.floor(shift(u, contours[c]!, sign, nodeGap));
          merge(u, contours[c]!, rel[c]!);
        }
      }
    }
    if (!u) return { lo: [-half], hi: [half], dx: 0 };
    u.lo.push(-half - u.dx);
    u.hi.push(half - u.dx);
    return u;
  };
  const x = new Float64Array(n), layer = new Int32Array(n), treeOf = new Int32Array(n);
  for (let q = order.length - 1; q >= 0; q--) {
    const v = order[q]!;
    if (up[v]! >= 0 && !fixed[up[v]!]) { contours[v] = lay(v, kids[v]!); continue; }
    const other = !radial && opposite ? kids[v]!.filter((c) => opposite(graph.nodes[c]!.id)) : [];
    for (const c of other) flip[c] = 1;
    lay(v, other.length ? kids[v]!.filter((c) => !flip[c]) : kids[v]!);
    if (other.length) lay(v, other);
  }
  let t = -1;
  for (const v of order) {
    const p = up[v]!;
    if (p < 0 || fixed[p]) { treeOf[v] = ++t; continue; }
    x[v] = x[p]! + rel[v]!;
    layer[v] = layer[p]! + step[v]!;
    flip[v] ||= flip[p]!;
    treeOf[v] = t;
  }

  let depth = 0;
  for (const v of order) depth = Math.max(depth, layer[v]! + 1);
  const thick = new Float64Array(depth), start = new Float64Array(depth);
  for (const v of order) thick[layer[v]!] = Math.max(thick[layer[v]!]!, along[v]!);
  for (let l = 1; l < depth; l++) start[l] = start[l - 1]! + thick[l - 1]! + layerGap;
  const lo = new Float64Array(t + 1).fill(Infinity), hi = new Float64Array(t + 1).fill(-Infinity);
  for (const v of order) {
    lo[treeOf[v]!] = Math.min(lo[treeOf[v]!]!, x[v]! - across[v]! / 2);
    hi[treeOf[v]!] = Math.max(hi[treeOf[v]!]!, x[v]! + across[v]! / 2);
  }

  const boxes: NodeBox[] = new Array(n);
  if (radial) placeRings(); else {
    let cursor = 0;
    const offset = Float64Array.from(lo, (l, i) => { const o = cursor - l; cursor += hi[i]! - l + nodeGap; return o; });
    for (const v of order) {
      const node = graph.nodes[v]!, l = layer[v]!;
      const a = start[l]! + (thick[l]! - along[v]!) / 2;
      const c = x[v]! + offset[treeOf[v]!]! - across[v]! / 2, s = flip[v] ? thick[0]! - a - along[v]! : a;
      boxes[v] = right ? { x: s, y: c, width: node.width, height: node.height } : { x: c, y: s, width: node.width, height: node.height };
    }
  }

  /**
   * Ring radius per depth of each tree. With `L` the tree's tidy width plus `nodeGap`, a node's angle is its tidy offset
   * from the root over `L`; `L` is 0 only for a tree of zero-size nodes with no `nodeGap`, all at the root's offset, so
   * they all take the root's angle. Two nodes of a ring whose circular tidy distance is `D` sit at a chord of at least `4rD/L`
   * (sin s >= 2s/pi), so `r >= L/4 * need/D` over each ring's neighbor pairs keeps their circles `nodeGap` apart; a pair
   * that is not neighbors needs no more than the neighbors between them. Rings also keep `layerGap` between them.
   */
  function placeRings() {
    let cursor = 0;
    for (let i = 0, q = 0; i <= t; i++) {
      const rings: number[][] = [];
      for (; q < order.length && treeOf[order[q]!] === i; q++) (rings[layer[order[q]!]!] ??= []).push(order[q]!);
      const root = rings[0]![0]!, L = hi[i]! - lo[i]! + nodeGap;
      let r = 0, outer = 0, x0 = Infinity, x1 = -Infinity;
      for (const ring of rings) {
        ring.sort((a, b) => x[a]! - x[b]! || a - b);
        const half = ring.reduce((m, v) => Math.max(m, across[v]! / 2), 0);
        if (ring !== rings[0]) r += outer + half + layerGap;
        outer = half;
        for (let k = 0; k < ring.length && ring.length > 1; k++) {
          const a = ring[k]!, b = ring[(k + 1) % ring.length]!;
          const d = k + 1 < ring.length ? x[b]! - x[a]! : L - (x[a]! - x[b]!);
          const D = Math.min(d, L - d);
          if (D > 0) r = Math.max(r, (L / 4) * ((across[a]! + across[b]!) / 2 + nodeGap) / D);
        }
        for (const v of ring) {
          const angle = -Math.PI / 2 + (L > 0 ? (2 * Math.PI * (x[v]! - x[root]!)) / L : 0), node = graph.nodes[v]!;
          boxes[v] = { x: r * Math.cos(angle) - node.width / 2, y: r * Math.sin(angle) - node.height / 2, width: node.width, height: node.height };
          x0 = Math.min(x0, boxes[v]!.x); x1 = Math.max(x1, boxes[v]!.x + node.width);
        }
      }
      for (const ring of rings) for (const v of ring) boxes[v] = { ...boxes[v]!, x: boxes[v]!.x - x0 + cursor };
      cursor += x1 - x0 + nodeGap;
    }
  }

  let x0 = Infinity, y0 = Infinity;
  for (const v of order) { x0 = Math.min(x0, boxes[v]!.x); y0 = Math.min(y0, boxes[v]!.y); }
  const pinned: NodeBox[] = [];
  graph.nodes.forEach((node, v) => { const p = fixed[v]; if (p) pinned.push(boxes[v] = { x: p.x, y: p.y, width: node.width, height: node.height }); });
  const overlap = (a: NodeBox, b: NodeBox) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const moved = (b: NodeBox) => ({ ...b, x: b.x - x0, y: b.y - y0 });
  // Limit: every laid out box against every fixed box, O(free x fixed), as in `layered`'s `aroundFixed`.
  if (order.some((v) => pinned.some((p) => overlap(moved(boxes[v]!), p)))) {
    const past = pinned.reduce((m, p) => Math.max(m, right ? p.x + p.width : p.y + p.height), -Infinity) + layerGap;
    if (right) x0 -= past; else y0 -= past;
  }
  for (const v of order) boxes[v] = moved(boxes[v]!);

  const nodes = new Map<Id, NodeBox>(graph.nodes.map((node, v) => [node.id, boxes[v]!]));
  const axis = radial ? undefined : right ? 'x' : 'y';
  const edges = new Map<EdgeId, EdgePath>(graph.edges.map((e, i) => {
    const [a, b] = ends[i]!;
    return [e.id, a === b ? { points: selfLoop(boxes[a]!, right, nodeGap), reversed: false } : straight(boxes[a]!, boxes[b]!, axis)];
  }));
  const parents = new Map<Id, EdgePath>();
  graph.nodes.forEach((node, v) => { if (up[v]! >= 0) parents.set(node.id, straight(boxes[up[v]!]!, boxes[v]!, axis)); });

  let bx0 = 0, by0 = 0, bx1 = 0, by1 = 0;
  const reach = (px: number, py: number) => { bx0 = Math.min(bx0, px); by0 = Math.min(by0, py); bx1 = Math.max(bx1, px); by1 = Math.max(by1, py); };
  for (const b of boxes) { reach(b.x, b.y); reach(b.x + b.width, b.y + b.height); }
  for (const p of edges.values()) for (const q of p.points) reach(q.x, q.y);
  return { nodes, edges, parents, width: bx1 - bx0, height: by1 - by0 };
}
