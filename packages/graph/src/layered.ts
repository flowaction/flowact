// Layered layout after Sugiyama, Tagawa, Toda 1981 (the four phases, barycenter ordering), Gansner,
// Koutsofios, North, Vo 1993 (network simplex layers), Barth, Juenger, Mutzel 2004 (bilayer cross counting), Brandes,
// Koepf 2001 (coordinates).
import type { Id } from '@flowact/data';
import type { EdgeId, Point } from './contract.ts';
import { apart, bundle, CLEAR, END_GAP, parentsOf, portOf, shareOf, sideOf, spread, straight, STUB, type EdgePath, type GraphLayout, type LayoutEdge, type LayoutGraph, type LayoutNode, type NodeBox } from './layout.ts';

export interface LayeredOptions {
  /** `'down'` stacks layers top to bottom, `'right'` left to right. Default `'down'`. */
  readonly direction?: 'down' | 'right';
  /** Space between two neighbors in one layer, px. Default 24. */
  readonly nodeGap?: number;
  /** Space between two layers, px. Default 48. */
  readonly layerGap?: number;
  /**
   * The result of an earlier call with the same options, before an edit. Parts the edit did not touch keep their
   * drawing; the others start from the earlier order. See `layered`.
   */
  readonly previous?: GraphLayout;
  /**
   * Which nodes of the `parent` hierarchy are containers, asked of each node some node names as `parent`: `'group'` is
   * a box around its descendants, `'lane'` a band across the layers as long as the whole layout. A lane inside another
   * container is a group. Without it, or for undefined, `parent` is not read. See `layered`.
   */
  readonly container?: (id: Id) => 'group' | 'lane' | undefined;
}

/**
 * Nodes and dummy nodes by index: `0..n-1` are the input nodes, `n..size-1` the dummies that split an edge longer than
 * one layer. `down[v]` and `up[v]` are the neighbors one layer below and above. Edge `e` spans `layer[b] - layer[a]`
 * layers between its upper end `a` and lower end `b`, and its dummies are `first[e]` on, top to bottom.
 */
interface Layering {
  readonly layer: number[];
  readonly size: number;
  readonly down: number[][];
  readonly up: number[][];
  readonly first: Int32Array;
}

/** Reverses the back edges of a DFS in node order, which leaves an acyclic graph. Self loops stay out. */
function breakCycles(n: number, ends: readonly (readonly [number, number])[]): Uint8Array {
  const out: number[][] = Array.from({ length: n }, () => []);
  ends.forEach(([a, b], e) => { if (a !== b) out[a]!.push(e); });
  const state = new Uint8Array(n); // 0 new, 1 on the DFS stack, 2 done
  const reversed = new Uint8Array(ends.length);
  for (let s = 0; s < n; s++) {
    if (state[s]) continue;
    const work: [number, number][] = [[s, 0]];
    state[s] = 1;
    while (work.length) {
      const top = work[work.length - 1]!;
      const [v, i] = top;
      const edges = out[v]!;
      if (i === edges.length) { state[v] = 2; work.pop(); continue; }
      top[1]++;
      const e = edges[i]!, w = ends[e]![1];
      if (state[w] === 1) reversed[e] = 1;
      else if (state[w] === 0) { state[w] = 1; work.push([w, 0]); }
    }
  }
  return reversed;
}

/**
 * Network simplex on one connected part (Gansner, Koutsofios, North, Vo 1993, section 2): `rank` starts feasible,
 * every edge `tail[f]` to `head[f]` at least one rank long, and ends with the least total span, the least rank 0, then
 * balanced. Runs at most `limit` exchanges; each keeps the ranks feasible and the span no longer, so a run cut short
 * keeps the ranks it reached.
 */
function simplex(n: number, tail: Int32Array, head: Int32Array, rank: Int32Array, limit: number): void {
  const m = tail.length, start = new Int32Array(n + 1), inc = new Int32Array(2 * m), net = new Int32Array(n);
  for (let f = 0; f < m; f++) { start[tail[f]! + 1]!++; start[head[f]! + 1]!++; net[tail[f]!]!++; net[head[f]!]!--; }
  for (let v = 0; v < n; v++) start[v + 1]! += start[v]!;
  const fill = start.slice(0, n);
  for (let f = 0; f < m; f++) { inc[fill[tail[f]!]!++] = f; inc[fill[head[f]!]!++] = f; }
  const slack = (f: number) => rank[head[f]!]! - rank[tail[f]!]! - 1;
  const other = (f: number, v: number) => (tail[f] === v ? head[f]! : tail[f]!);

  // Feasible tree: tight edges grown from node 0. When it stops short, the tree's ranks shift by the least slack of an
  // edge with one end in it, which makes that edge tight, and the growth goes on.
  const tree = new Uint8Array(m), held = new Uint8Array(n), order = [0];
  held[0] = 1;
  for (let scanned = 0; ; scanned = 0) {
    for (; scanned < order.length; scanned++) {
      const v = order[scanned]!;
      for (let i = start[v]!; i < start[v + 1]!; i++) {
        const f = inc[i]!, w = other(f, v);
        if (!held[w] && slack(f) === 0) { tree[f] = 1; held[w] = 1; order.push(w); }
      }
    }
    if (order.length === n) break;
    let best = -1;
    for (let f = 0; f < m; f++) if (held[tail[f]!] !== held[head[f]!] && (best < 0 || slack(f) < slack(best))) best = f;
    const shift = held[tail[best]!] ? slack(best) : -slack(best);
    for (const v of order) rank[v]! += shift;
  }

  // The tree rooted at node 0: `parent[v]` is the tree edge up, -1 at the root; `lim[v]` the postorder number and
  // `low[v]` the least one below v, so w is below v when low[v] <= lim[w] <= lim[v]. `cut[v]` is the cut value of
  // `parent[v]`: the edges from its tail side to its head side less those back. The side below v sends out `sum[v]`,
  // its nodes' out-degrees less their in-degrees, so the cut value is `sum[v]` when v is the tail and `-sum[v]` if not.
  const parent = new Int32Array(n).fill(-1), low = new Int32Array(n), lim = new Int32Array(n), byLim = new Int32Array(n);
  const sum = new Int32Array(n), cut = new Int32Array(n), next = new Int32Array(n), stack = new Int32Array(n);
  const below = (c: number, w: number) => low[c]! <= lim[w]! && lim[w]! <= lim[c]!;
  /** Numbers the tree below `a` in postorder from `low[a]` and sets its cut values; `a` keeps its parent edge. */
  const number = (a: number) => {
    let top = 0, k = low[a]!;
    stack[0] = a; next[a] = start[a]!; sum[a] = net[a]!;
    while (top >= 0) {
      const v = stack[top]!;
      if (next[v]! < start[v + 1]!) {
        const f = inc[next[v]!++]!;
        if (!tree[f] || f === parent[v]) continue;
        const w = other(f, v);
        parent[w] = f; low[w] = k; next[w] = start[w]!; sum[w] = net[w]!; stack[++top] = w;
      } else {
        lim[v] = k; byLim[k++] = v; top--;
        if (v !== a) { sum[stack[top]!]! += sum[v]!; cut[v] = tail[parent[v]!] === v ? sum[v]! : -sum[v]!; }
      }
    }
  };
  number(0);

  // Exchanges: the tree edge with the most negative cut value leaves (the paper searches cyclically for any negative
  // one, which stalled on dense random graphs in runs of exchanges that move no rank); the edge of least slack from its
  // head side to its tail side enters, the side below it shifts so the new edge is tight, and the tree is numbered
  // again below the lowest common ancestor of the new edge's ends, whose subtree keeps its nodes.
  for (let k = 0; k < limit; k++) {
    let c = -1;
    for (let v = 0; v < n; v++) if (parent[v]! >= 0 && cut[v]! < 0 && (c < 0 || cut[v]! < cut[c]!)) c = v;
    if (c < 0) break;
    const tailBelow = tail[parent[c]!] === c;
    let enter = -1;
    for (let l = low[c]!; l <= lim[c]!; l++) {
      const v = byLim[l]!;
      for (let i = start[v]!; i < start[v + 1]!; i++) {
        const f = inc[i]!;
        if ((head[f] === v) === tailBelow && !below(c, other(f, v)) && (enter < 0 || slack(f) < slack(enter))) enter = f;
      }
    }
    const shift = tailBelow ? -slack(enter) : slack(enter);
    for (let l = low[c]!; l <= lim[c]!; l++) rank[byLim[l]!]! += shift;
    tree[parent[c]!] = 0;
    tree[enter] = 1;
    let a = below(c, tail[enter]!) ? head[enter]! : tail[enter]!;
    while (!below(a, c)) a = other(parent[a]!, a);
    number(a);
  }

  let least = rank[0]!;
  for (const r of rank) least = Math.min(least, r);
  const count = new Int32Array(n);
  for (let v = 0; v < n; v++) count[(rank[v]! -= least)]!++;
  // Balance: a node with as many edges in as out moves, in node order, to the rank in its feasible range with the
  // fewest nodes, which keeps the span.
  for (let v = 0; v < n; v++) {
    let lo = 0, hi = n, degree = 0;
    for (let i = start[v]!; i < start[v + 1]!; i++) {
      const f = inc[i]!;
      if (head[f] === v) { lo = Math.max(lo, rank[tail[f]!]! + 1); degree++; } else { hi = Math.min(hi, rank[head[f]!]! - 1); degree--; }
    }
    if (degree) continue;
    let to = rank[v]!;
    for (let r = lo; r <= hi; r++) if (count[r]! < count[to]!) to = r;
    count[rank[v]!]!--;
    count[(rank[v] = to)]!++;
  }
}

/**
 * Network simplex layers (`simplex`) of each weakly connected part of the acyclic `dag`, from longest-path layers from
 * the sources. A part is ranked on its own in node and edge input order, so it gets the same layers alone as in the
 * whole graph (`flat` seeds a part from the whole graph's order).
 */
function rankLayers(n: number, dag: readonly (readonly [number, number])[]): number[] {
  const out: number[][] = Array.from({ length: n }, () => []), indeg = new Int32Array(n);
  for (const [a, b] of dag) if (a !== b) { out[a]!.push(b); indeg[b]!++; }
  const layer: number[] = new Array(n).fill(0), queue: number[] = [];
  for (let v = 0; v < n; v++) if (!indeg[v]) queue.push(v);
  for (let q = 0; q < queue.length; q++) {
    const v = queue[q]!;
    for (const w of out[v]!) { layer[w] = Math.max(layer[w]!, layer[v]! + 1); if (!--indeg[w]!) queue.push(w); }
  }
  const at = new Int32Array(n);
  for (const part of partsOf(n, dag)) {
    if (part.nodes.length < 3) continue;
    part.nodes.forEach((v, i) => { at[v] = i; });
    const edges = part.edges.filter((e) => dag[e]![0] !== dag[e]![1]);
    const rank = Int32Array.from(part.nodes, (v) => layer[v]!);
    // Limit: 2 exchanges per node cap the worst case at 2n exchanges of O(n + m) each (measured at most 0.79 per
    // node on 300 random DAGs of up to 3,000 nodes, 0.47 on the 10,000-node scale page). A part that hits the cap keeps
    // the feasible layering it reached, no longer in span than longest path; raise the cap if a measured graph does.
    simplex(part.nodes.length, Int32Array.from(edges, (e) => at[dag[e]![0]]!), Int32Array.from(edges, (e) => at[dag[e]![1]]!), rank, 2 * part.nodes.length);
    part.nodes.forEach((v, i) => { layer[v] = rank[i]!; });
  }
  return layer;
}

/** Network simplex layers (`rankLayers`), or `ranked` when given, then every edge longer than one layer split by dummy nodes. */
function assignLayers(n: number, ends: readonly (readonly [number, number])[], reversed: Uint8Array, ranked?: readonly number[]): Layering {
  const dag = ends.map(([a, b], e) => (reversed[e] ? [b, a] as const : [a, b] as const));
  const layer = ranked ? ranked.slice() : rankLayers(n, dag);
  const down: number[][] = Array.from({ length: n }, () => []), up: number[][] = Array.from({ length: n }, () => []);
  const first = new Int32Array(ends.length).fill(-1);
  let size = n;
  dag.forEach(([a, b], e) => {
    if (a === b) return;
    let prev = a;
    if (layer[b]! - layer[a]! > 1) first[e] = size;
    for (let l = layer[a]! + 1; l < layer[b]!; l++) {
      const d = size++;
      layer[d] = l; down.push([]); up.push([prev]); down[prev]!.push(d); prev = d;
    }
    down[prev]!.push(b); up[b]!.push(prev);
  });
  return { layer, size, down, up, first };
}

/** Crossings between two adjacent layers: inversions of the south positions in edge order (Barth et al. 2004). */
function bilayerCrossings(north: readonly number[], down: readonly number[][], pos: Int32Array, southSize: number): number {
  const tree = new Int32Array(southSize + 1);
  let crossings = 0, inserted = 0;
  for (const u of north) {
    const south = down[u]!.map((v) => pos[v]!).sort((a, b) => a - b);
    for (const p of south) {
      let below = 0;
      for (let i = p + 1; i > 0; i -= i & -i) below += tree[i]!;
      crossings += inserted - below;
      for (let i = p + 1; i <= southSize; i += i & -i) tree[i]!++;
      inserted++;
    }
  }
  return crossings;
}

/**
 * How far off its node's middle each edge end at a port is, across the layers, between -0.5 and 0.5 places: keyed by the
 * node and the vertex the edge goes to next. Undefined in a graph without ports.
 */
function leansOf(graph: LayoutGraph, ends: readonly (readonly [number, number])[], g: Layering, right: boolean): ReadonlyMap<number, number> | undefined {
  const out = new Map<number, number>();
  graph.edges.forEach((e, i) => {
    const [a, b] = ends[i]!, span = Math.abs(g.layer[b]! - g.layer[a]!), d = g.first[i]!;
    if (a === b) return;
    for (const [v, w, id] of [[a, b, e.sourcePort], [b, a, e.targetPort]] as const) {
      const p = portOf(graph.nodes[v]!.ports, id);
      if (!p) continue;
      const s = sideOf(p), off = s % 2 === (right ? 0 : 1) ? shareOf(p) - 0.5 : s === (right ? 1 : 0) ? 0.5 : -0.5;
      out.set(v * g.size + (d < 0 ? w : g.layer[v]! < g.layer[w]! ? d : d + span - 2), 0.9 * off);
    }
  });
  return out.size ? out : undefined;
}

/** `bilayerCrossings` over ends at ports: two edges of one node that leave from ports in the other order cross too. */
function leanCrossings(north: readonly number[], down: readonly number[][], pos: Int32Array, lean: ReadonlyMap<number, number>, size: number): number {
  const at = (v: number, w: number) => pos[v]! + (lean.get(v * size + w) ?? 0);
  const list = north.flatMap((u) => down[u]!.map((v) => [at(u, v), at(v, u)] as const)).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const rank = new Map([...new Set(list.map((p) => p[1]))].sort((p, q) => p - q).map((v, i) => [v, i]));
  // One pair per node, so its crossings are those of a layer of one edge each.
  return bilayerCrossings(list.map((_, i) => i), list.map((_, i) => [i]), Int32Array.from(list, (p) => rank.get(p[1])!), rank.size);
}

function countCrossings(layers: readonly number[][], down: readonly number[][], pos: Int32Array, lean?: ReadonlyMap<number, number>, size = 0): number {
  let total = 0;
  if (lean) {
    for (let i = 0; i + 1 < layers.length; i++) total += leanCrossings(layers[i]!, down, pos, lean, size);
    return total;
  }
  for (let i = 0; i + 1 < layers.length; i++) total += bilayerCrossings(layers[i]!, down, pos, layers[i + 1]!.length);
  return total;
}

/**
 * Places the movable nodes of `layer` by barycenter of their fixed-side neighbors; `pinned` nodes and nodes without
 * neighbors keep their slot. `bary` is scratch by node index, NaN for a node that keeps its slot.
 */
function sortByBarycenter(layer: readonly number[], fixedSide: readonly number[][], pos: Int32Array, bary: Float64Array, pinned?: Uint8Array, lean?: ReadonlyMap<number, number>): number[] {
  for (const v of layer) {
    const ns = fixedSide[v]!;
    bary[v] = ns.length && !pinned?.[v] ? ns.reduce((s, u) => s + pos[u]! + (lean?.get(u * pos.length + v) ?? 0), 0) / ns.length : NaN;
  }
  const movable = layer.filter((v) => !Number.isNaN(bary[v]!)).sort((a, b) => bary[a]! - bary[b]! || pos[a]! - pos[b]!);
  let m = 0;
  const next = layer.map((v) => (!Number.isNaN(bary[v]!) ? movable[m++]! : v));
  next.forEach((v, i) => { pos[v] = i; });
  return next;
}

/**
 * Alternating down and up barycenter sweeps, keeping the best order; stops after 4 sweeps without improvement. With
 * `seed` (an earlier across center per node and dummy, NaN if none) the first order sorts each layer by it, one
 * without it taking the mean of its upper neighbors, and the sweeps replace that order only when they cross less.
 * `pinned` nodes keep their slots in every sweep, so their order within a layer stays the first order. With `band`
 * (per node and dummy) every order is stable sorted by band, so the crossings counted are those of the drawn order.
 * `lean` places the ends of edges at ports off their node's middle (`leansOf`).
 */
function reduceCrossings(g: Layering, height: number, seed?: Float64Array, band?: Int32Array, pinned?: Uint8Array, lean?: ReadonlyMap<number, number>, maxSweeps = 24): number[][] {
  const layers: number[][] = Array.from({ length: height }, () => []);
  for (let v = 0; v < g.size; v++) layers[g.layer[v]!]!.push(v);
  const pos = new Int32Array(g.size), bary = new Float64Array(g.size);
  const banded = (l: number[]) => {
    if (band) { l.sort((u, v) => band[u]! - band[v]!); l.forEach((v, i) => { pos[v] = i; }); }
    return l;
  };
  const place = () => { for (const l of layers) banded(l).forEach((v, i) => { pos[v] = i; }); };
  if (seed) {
    const key = new Float64Array(g.size).fill(NaN);
    key.set(seed);
    for (const l of layers) {
      for (const v of l) {
        if (!Number.isNaN(key[v]!)) continue;
        const known = g.up[v]!.map((u) => key[u]!).filter((k) => k < Infinity);
        key[v] = known.length ? known.reduce((s, k) => s + k, 0) / known.length : Infinity;
      }
      l.sort((a, b) => key[a]! - key[b]! || a - b);
    }
    place();
  } else {
    place();
    for (let i = 1; i < height; i++) layers[i] = banded(sortByBarycenter(layers[i]!, g.up, pos, bary, undefined, lean));
  }
  let best = layers.map((l) => l.slice()), bestCrossings = countCrossings(layers, g.down, pos, lean, g.size), stale = 0, sweeps = 0;
  while (sweeps < maxSweeps && stale < 4 && bestCrossings > 0) {
    if (sweeps % 2 === 0) for (let i = height - 2; i >= 0; i--) layers[i] = banded(sortByBarycenter(layers[i]!, g.down, pos, bary, pinned, lean));
    else for (let i = 1; i < height; i++) layers[i] = banded(sortByBarycenter(layers[i]!, g.up, pos, bary, pinned, lean));
    sweeps++;
    const c = countCrossings(layers, g.down, pos, lean, g.size);
    if (c < bestCrossings) { bestCrossings = c; best = layers.map((l) => l.slice()); stale = 0; } else stale++;
  }
  return best;
}

/**
 * Settles class shifts given as constraints `shift[a] <= shift[b] + d`, packed `a, b, d` in `pushes`. The 2001
 * compaction shifts a class only against its neighbor's unshifted coordinates, which overlaps once that neighbor class
 * moves too, so the shifts are relaxed to a fixpoint. A proper layering gives acyclic constraints that settle within
 * one pass per class; a constraint cycle would lower shifts forever, so more passes throw.
 */
export function relaxShifts(pushes: readonly number[], size: number, classes: number): Float64Array {
  const shift = new Float64Array(size).fill(Infinity);
  for (let pass = 0, changed = true; changed; pass++) {
    if (pass > classes + 1) throw new Error(`layered: class shifts did not settle in ${classes + 1} passes; the layering is not proper`);
    changed = false;
    for (let i = 0; i < pushes.length; i += 3) {
      const a = pushes[i]!, b = pushes[i + 1]!, d = pushes[i + 2]!;
      const s = (shift[b]! < Infinity ? shift[b]! : 0) + d;
      if (s < shift[a]!) { shift[a] = s; changed = true; }
    }
  }
  return shift;
}

/**
 * Brandes-Koepf for one of the four directions, on layers already flipped to it: `layers` top to bottom in the sweep
 * direction, `up` the neighbors on the previous layer. `sep(u, v)` is the least center distance of two neighbors.
 */
function alignAndCompact(layers: readonly number[][], up: readonly number[][], marked: Set<number>, size: number, sep: (u: number, v: number) => number): Float64Array {
  const pos = new Int32Array(size), pred = new Int32Array(size).fill(-1);
  for (const l of layers) l.forEach((v, i) => { pos[v] = i; if (i) pred[v] = l[i - 1]!; });
  const root = Int32Array.from({ length: size }, (_, v) => v), align = Int32Array.from(root);
  for (let i = 1; i < layers.length; i++) {
    let r = -1;
    for (const v of layers[i]!) {
      const us = up[v]!.slice().sort((a, b) => pos[a]! - pos[b]!), d = us.length;
      if (!d) continue;
      for (const m of new Set([Math.floor((d - 1) / 2), Math.ceil((d - 1) / 2)])) {
        const u = us[m]!;
        if (align[v] === v && !marked.has(u * size + v) && r < pos[u]!) { align[u] = v; root[v] = root[u]!; align[v] = root[v]!; r = pos[u]!; }
      }
    }
  }
  const sink = Int32Array.from({ length: size }, (_, v) => v), x = new Float64Array(size).fill(NaN), pushes: number[] = [];
  const placeBlock = (v: number): void => {
    if (!Number.isNaN(x[v]!)) return;
    x[v] = 0;
    let w = v;
    do {
      const p = pred[w]!;
      if (p >= 0) {
        const u = root[p]!;
        placeBlock(u);
        if (sink[v] === v) sink[v] = sink[u]!;
        if (sink[v] !== sink[u]) pushes.push(sink[u]!, sink[v]!, x[v]! - x[u]! - sep(p, w));
        else x[v] = Math.max(x[v]!, x[u]! + sep(p, w));
      }
      w = align[w]!;
    } while (w !== v);
  };
  let classes = 0;
  for (let v = 0; v < size; v++) if (root[v] === v) placeBlock(v);
  for (let v = 0; v < size; v++) if (root[v] === v && sink[v] === v) classes++;
  const shift = relaxShifts(pushes, size, classes);
  const xs = new Float64Array(size);
  for (const l of layers) for (const v of l) { const r = root[v]!, s = shift[sink[r]!]!; xs[v] = x[r]! + (s < Infinity ? s : 0); }
  return xs;
}

/** Type 1 conflicts: non-inner segments that cross an inner segment (dummy to dummy) are not aligned. Keys both ways. */
function markConflicts(layers: readonly number[][], up: readonly number[][], n: number, size: number): Set<number> {
  const marked = new Set<number>(), pos = new Int32Array(size);
  for (const l of layers) l.forEach((v, i) => { pos[v] = i; });
  for (let i = 1; i + 1 < layers.length; i++) {
    const lower = layers[i + 1]!;
    let k0 = 0, l = 0;
    for (let l1 = 0; l1 < lower.length; l1++) {
      const v = lower[l1]!, above = up[v]!;
      const inner = v >= n && above.length === 1 && above[0]! >= n ? above[0]! : -1;
      if (l1 === lower.length - 1 || inner >= 0) {
        const k1 = inner >= 0 ? pos[inner]! : layers[i]!.length - 1;
        for (; l <= l1; l++) {
          const w = lower[l]!;
          for (const u of up[w]!) if (pos[u]! < k0 || pos[u]! > k1) marked.add(u * size + w).add(w * size + u);
        }
        k0 = k1;
      }
    }
  }
  return marked;
}

/** Balanced Brandes-Koepf centers: four alignments, aligned to the narrowest, then the mean of the two median candidates. */
function assignCoordinates(layers: readonly number[][], g: Layering, n: number, sep: (u: number, v: number) => number): Float64Array {
  const marked = markConflicts(layers, g.up, n, g.size);
  const runs: { xs: Float64Array; min: number; max: number; left: boolean }[] = [];
  for (const vertical of ['down', 'up']) for (const horizontal of ['left', 'right']) {
    let ls = vertical === 'down' ? layers : layers.slice().reverse();
    if (horizontal === 'right') ls = ls.map((l) => l.slice().reverse());
    const xs = alignAndCompact(ls, vertical === 'down' ? g.up : g.down, marked, g.size, sep);
    if (horizontal === 'right') for (let v = 0; v < g.size; v++) xs[v] = -xs[v]!;
    let min = Infinity, max = -Infinity;
    for (const x of xs) { min = Math.min(min, x); max = Math.max(max, x); }
    runs.push({ xs, min, max, left: horizontal === 'left' });
  }
  const narrow = runs.reduce((a, b) => (b.max - b.min < a.max - a.min ? b : a));
  for (const r of runs) { const d = r.left ? narrow.min - r.min : narrow.max - r.max; for (let v = 0; v < g.size; v++) r.xs[v]! += d; }
  // Each run keeps every neighbor pair at least `sep` apart, so each order statistic, and the mean of two, does too.
  const x = new Float64Array(g.size);
  for (let v = 0; v < g.size; v++) { const c = runs.map((r) => r.xs[v]!).sort((a, b) => a - b); x[v] = (c[1]! + c[2]!) / 2; }
  return x;
}

/** A part's bounds, every box and point, in layout coordinates. */
interface Bounds { x0: number; y0: number; x1: number; y1: number }

function bounds(boxes: readonly NodeBox[], paths: readonly EdgePath[]): Bounds {
  const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const reach = (x: number, y: number) => { r.x0 = Math.min(r.x0, x); r.y0 = Math.min(r.y0, y); r.x1 = Math.max(r.x1, x); r.y1 = Math.max(r.y1, y); };
  for (const b of boxes) { reach(b.x, b.y); reach(b.x + b.width, b.y + b.height); }
  for (const p of paths) for (const q of p.points) reach(q.x, q.y);
  return r;
}

const onBorder = (b: NodeBox, p: Point | undefined) => p !== undefined && p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height
  && (p.x === b.x || p.x === b.x + b.width || p.y === b.y || p.y === b.y + b.height);

/**
 * Layered (Sugiyama) layout: DFS cycle break, network simplex layers, barycenter sweeps, Brandes-Koepf coordinates, and
 * right-angled edges (`connected`): an edge of `n` layers has `2n + 2` points, runs along the layers at each end and
 * dummy node and turns across in the gaps between layers, two points in a row equal where it does not turn, so it
 * crosses no box when `layerGap` is above 0. Each weakly connected part is laid out on its own and the parts sit side by side
 * across the layers, smallest first. Throws `RangeError` on a duplicate node or edge id, an edge end that is not a node, or a
 * size or gap that is not a finite number of 0 or more. A node whose `fixed` has two finite values keeps that corner;
 * see `aroundFixed`. With `container`, the `parent` hierarchy is laid out as containers; see `nested`. The hierarchy
 * lines (`parents`) stay empty.
 *
 * With `previous`, a part whose nodes all keep their size and whose edges all keep their id and ends keeps its earlier
 * drawing. Any other part starts its layer orders from the earlier across order and keeps the earlier corner of its old
 * nodes if that corner is at 0 or more and the part fits there; otherwise it goes past every other part. A part where
 * only node sizes changed that no longer fits pushes the parts past its earlier far side across instead, so it keeps
 * its place in the row; not when a container in it changed size.
 */
export function layered(graph: LayoutGraph, options: LayeredOptions = {}): GraphLayout {
  const { direction = 'down', nodeGap = 24, layerGap = 48, previous } = options;
  const length = (v: number, what: string) => {
    if (!(Number.isFinite(v) && v >= 0)) throw new RangeError(`layered: ${what} must be a finite number of 0 or more, got ${v}`);
    return v;
  };
  length(nodeGap, 'nodeGap');
  length(layerGap, 'layerGap');
  const right = direction === 'right';
  const n = graph.nodes.length;
  const index = new Map<Id, number>();
  graph.nodes.forEach((node, i) => {
    if (index.has(node.id)) throw new RangeError(`layered: duplicate node id ${String(node.id)}`);
    index.set(node.id, i);
    length(node.width, `node ${String(node.id)} size`);
    length(node.height, `node ${String(node.id)} size`);
  });
  const seen = new Set<EdgeId>();
  const ends = graph.edges.map((e) => {
    if (seen.has(e.id)) throw new RangeError(`layered: duplicate edge id ${e.id}`);
    seen.add(e.id);
    const a = index.get(e.source), b = index.get(e.target);
    if (a === undefined || b === undefined) throw new RangeError(`layered: edge ${e.id} has an end that is not a node`);
    return [a, b] as const;
  });
  const fixed = graph.nodes.map(({ fixed: p }) => (p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : undefined));
  const pinned = fixed.some(Boolean), h = !pinned && options.container ? hierarchy(graph, index, options.container) : undefined;
  if (!pinned && !h?.kind.some(Boolean)) return flat(graph, ends, right, nodeGap, layerGap, previous);
  // `flat` gives each kind of end its own point; the paths these build around fixed boxes and into containers do not.
  const out = h ? nested(graph, ends, h, right, nodeGap, layerGap, previous) : aroundFixed(graph, fixed, ends, { ...options, direction, nodeGap, layerGap });
  apart(out.nodes, graph.edges, out.edges as Map<EdgeId, EdgePath>);
  // A line may cross a container's border but not its header.
  const walls = new Map<Id, NodeBox>();
  if (h) graph.nodes.forEach((node, v) => {
    const b = out.nodes.get(node.id)!;
    if (h.kind[v]) walls.set(node.id, right ? { ...b, width: node.width } : { ...b, height: node.height });
  });
  bundle(out.nodes, graph.edges, out.edges as Map<EdgeId, EdgePath>, walls);
  return out;
}

/** Each edge's `look` when a `layered` result was laid out, which `previous` keeps only for edges that kept it. */
const looks = new WeakMap<GraphLayout, ReadonlyMap<EdgeId, string | undefined>>();
const keep = <L extends GraphLayout>(graph: LayoutGraph, layout: L): L => {
  const at = graph.edges.some(ported) ? new Map(graph.nodes.map((v) => [v.id, v])) : undefined;
  looks.set(layout, new Map(graph.edges.map((e) => [e.id, lookOf(e, at?.get(e.source), at?.get(e.target))])));
  return layout;
};
const ported = (e: LayoutEdge) => e.sourcePort !== undefined || e.targetPort !== undefined;
/** An edge's `look`, with where its ports are: an edge that leaves from elsewhere is drawn anew. */
const lookOf = (e: LayoutEdge, source: LayoutNode | undefined, target: LayoutNode | undefined) =>
  (ported(e) ? JSON.stringify([e.look, portOf(source?.ports, e.sourcePort), portOf(target?.ports, e.targetPort)]) : e.look);

const GROUP = 1, LANE = 2;

/**
 * The containers of the `parent` hierarchy (`parentsOf`): `kind[v]` is 0, `GROUP` or `LANE`, `owner[v]` the nearest
 * container above v or -1, and `depth[v]` the number of containers above v. A node with a child is a container when
 * `container` names it; a lane is a group unless its owner is -1.
 */
function hierarchy(graph: LayoutGraph, index: ReadonlyMap<Id, number>, container: (id: Id) => 'group' | 'lane' | undefined) {
  const n = graph.nodes.length, up = parentsOf(graph, index);
  const kind = new Uint8Array(n), owner = new Int32Array(n).fill(-2), depth = new Int32Array(n);
  for (let v = 0; v < n; v++) {
    const p = up[v]!;
    if (p >= 0 && !kind[p]) { const k = container(graph.nodes[p]!.id); if (k) kind[p] = k === 'lane' ? LANE : GROUP; }
  }
  const settle = (v: number): number => {
    if (owner[v] === -2) {
      const p = up[v]!;
      owner[v] = p < 0 ? -1 : kind[p] ? p : settle(p);
      if (p >= 0) settle(p);
      depth[v] = owner[v]! < 0 ? 0 : depth[owner[v]!]! + 1;
      if (kind[v] === LANE && owner[v]! >= 0) kind[v] = GROUP;
    }
    return owner[v]!;
  };
  for (let v = 0; v < n; v++) settle(v);
  return { kind, owner, depth };
}

/**
 * Each container of `graph` (`LayeredOptions.container`), with whether it is a lane and its depth among containers, 0
 * outermost: what `layered` with `container` lays out as containers, for a view to draw. Fixed nodes are left out
 * first, as `layered` leaves them out of the layering.
 */
export function containersOf(graph: LayoutGraph, container: (id: Id) => 'group' | 'lane' | undefined): Map<Id, { readonly lane: boolean; readonly depth: number }> {
  const free = graph.nodes.filter(({ fixed: p }) => !(p && Number.isFinite(p.x) && Number.isFinite(p.y)));
  const h = hierarchy({ nodes: free, edges: [] }, new Map(free.map((v, i) => [v.id, i])), container);
  const out = new Map<Id, { lane: boolean; depth: number }>();
  free.forEach((v, i) => { if (h.kind[i]) out.set(v.id, { lane: h.kind[i] === LANE, depth: h.depth[i]! }); });
  return out;
}

/**
 * Each container's own layout of what it holds, by container id, and the root's, of each nested result: under `ROOT`
 * without lanes, under `LANES` (a `Banded`) with them.
 */
const scopes = new WeakMap<GraphLayout, ReadonlyMap<unknown, GraphLayout>>();
const ROOT = Symbol('root'), LANES = Symbol('lanes');

/**
 * Containers laid out from the inside out. Each container's children, its descendants through
 * nodes that are not containers, are laid out by `flat` on their own with each layer starting at its leading side, and
 * the container is then one node of that size where it sits: its own box is a header at its start along the layers,
 * with what it holds after it, `nodeGap / 2` from its border. An edge is laid out among the children of the innermost
 * container holding both ends, between the children holding them; where an end is deeper, its path goes `into` the
 * child, past headers and around boxes. An edge between a container and its own descendant runs from the container's
 * header line. Lanes, the root's lane containers, are bands holding their children (`inLanes`), and an edge with a lane
 * end is `straight`'s path. Paths drop the points that do not turn. With `previous`, each container and the root start
 * from their own earlier layout.
 */
function nested(graph: LayoutGraph, ends: readonly (readonly [number, number])[], h: ReturnType<typeof hierarchy>, right: boolean, nodeGap: number, layerGap: number, previous: GraphLayout | undefined): GraphLayout {
  const { kind, owner, depth } = h;
  const n = graph.nodes.length, pad = nodeGap / 2;
  const id = (v: number) => graph.nodes[v]!.id;
  // Lane children are laid out with the root's nodes.
  const home = (v: number) => (owner[v]! >= 0 && kind[owner[v]!] === LANE ? -1 : owner[v]!);
  const items = new Map<number, number[]>([[-1, []]]);
  for (let v = 0; v < n; v++) if (kind[v] === GROUP) items.set(v, []);
  for (let v = 0; v < n; v++) if (kind[v] !== LANE) items.get(home(v))!.push(v);
  const lift = (v: number, scope: number) => { while (home(v) !== scope) v = home(v); return v; };
  const above = (v: number) => { const out = [v]; while (v >= 0) out.push((v = home(v))); return out; };

  // Each edge's scope and the scope's two ends, or how it is drawn when no scope lays it out.
  const scopeEdges = new Map<number, number[]>([...items.keys()].map((c) => [c, []]));
  const how = ends.map(([a, b], e): { scope: number; a: number; b: number } | 'straight' | 'header' => {
    if (kind[a] === LANE || kind[b] === LANE) return 'straight';
    const chain = new Set(above(a));
    let scope = a === b ? home(a) : b;
    while (!chain.has(scope)) scope = home(scope);
    if (a !== b && (scope === a || scope === b)) return 'header';
    scopeEdges.get(scope)!.push(e);
    return { scope, a: lift(a, scope), b: lift(b, scope) };
  });

  // A container a line goes into has room for it beside what it holds: `CLEAR` from its border and `STUB` from the boxes.
  const entered = new Set<number>();
  ends.forEach(([a, b], e) => {
    const w = how[e]!;
    if (w === 'straight') return;
    // Up to and with the scope, in whose own room the line runs beside the child it goes into.
    for (const v of [a, b]) for (let c = home(v), deep = w === 'header' || home(v) !== w.scope; deep && c >= 0; c = home(c)) { entered.add(c); deep = w === 'header' || c !== w.scope; }
  });
  const padOf = (c: number) => (entered.has(c) ? Math.max(pad, CLEAR + STUB) : pad);
  /** How far a line inside container `c` runs from its header or far border. */
  const inset = (c: number) => (entered.has(c) ? Math.max(CLEAR, Math.min(padOf(c) / 2, padOf(c) - STUB)) : pad / 2);

  const own = (v: number) => (right ? [graph.nodes[v]!.width, graph.nodes[v]!.height] : [graph.nodes[v]!.height, graph.nodes[v]!.width]) as [number, number];
  const size = new Map<number, { width: number; height: number }>();
  const laid = new Map<unknown, GraphLayout>();
  const before = previous && scopes.get(previous);
  const local = (scope: number) => {
    const vs = items.get(scope)!, at = new Map(vs.map((v, i) => [v, i])), es = scopeEdges.get(scope)!;
    const nodes: LayoutNode[] = vs.map((v) => ({ id: id(v), ...(size.get(v) ?? graph.nodes[v]!) }));
    const edges: LayoutEdge[] = es.map((e) => graph.edges[e]!);
    const pairs = es.map((e) => { const w = how[e] as { a: number; b: number }; return [at.get(w.a)!, at.get(w.b)!] as const; });
    return { graph: { nodes, edges }, pairs, holds: new Set(vs.flatMap((v, i) => (size.has(v) ? [i] : []))) };
  };
  const groups = [...items.keys()].filter((c) => c >= 0).sort((a, b) => depth[b]! - depth[a]! || a - b);
  for (const c of groups) {
    const { graph: g, pairs, holds } = local(c);
    const layout = flat(g, pairs, right, nodeGap, layerGap, before?.get(id(c)), holds, true);
    laid.set(id(c), layout);
    const [along, across] = own(c);
    const [w, l] = right ? [layout.height, layout.width] : [layout.width, layout.height];
    const wide = Math.max(across, w + 2 * padOf(c)), long = along + l + 2 * padOf(c);
    size.set(c, right ? { width: long, height: wide } : { width: wide, height: long });
  }
  const lanes = graph.nodes.map((_, v) => v).filter((v) => kind[v] === LANE);
  const top = local(-1);
  let root: Pick<GraphLayout, 'nodes' | 'edges'>, bands: NodeBox[] = [];
  if (lanes.length) {
    const laneOf = new Map(lanes.map((v, k) => [v, k + 1]));
    const band = Int32Array.from(items.get(-1)!, (v) => laneOf.get(owner[v]!) ?? 0);
    const across = Float64Array.from([0, ...lanes.map((v) => own(v)[1])]);
    const header = lanes.reduce((m, v) => Math.max(m, own(v)[0]), 0);
    const r = inLanes(top.graph, top.pairs, band, [undefined, ...lanes.map(id)], across, header, right, nodeGap, layerGap, before?.get(LANES) as Banded | undefined);
    root = r;
    bands = r.bands;
    laid.set(LANES, r.local);
  } else laid.set(ROOT, (root = flat(top.graph, top.pairs, right, nodeGap, layerGap, before?.get(ROOT) ?? previous, top.holds)));

  // From the outside in: each container's layout moved into its box.
  const boxes: NodeBox[] = new Array(n), paths: EdgePath[] = new Array(ends.length);
  const place = (scope: number, layout: Pick<GraphLayout, 'nodes' | 'edges'>, d: Point) => {
    const move = (p: Point): Point => ({ x: p.x + d.x, y: p.y + d.y });
    for (const v of items.get(scope)!) { const b = layout.nodes.get(id(v))!; boxes[v] = { ...b, ...move(b) }; }
    for (const e of scopeEdges.get(scope)!) { const p = layout.edges.get(graph.edges[e]!.id)!; paths[e] = { points: p.points.map(move), reversed: p.reversed }; }
  };
  place(-1, root, { x: 0, y: 0 });
  lanes.forEach((v, k) => { boxes[v] = bands[k + 1]!; });
  for (const c of groups.slice().reverse()) {
    const b = boxes[c]!, layout = laid.get(id(c))!, [along] = own(c);
    const start = right ? { x: b.x + along + padOf(c), y: b.y + (b.height - layout.height) / 2 } : { x: b.x + (b.width - layout.width) / 2, y: b.y + along + padOf(c) };
    place(c, layout, start);
  }

  // Coordinates across (`a`) and along (`t`) the layers.
  const at = (a: number, t: number): Point => (right ? { x: t, y: a } : { x: a, y: t });
  const across = (b: NodeBox) => (right ? b.y : b.x), wide = (b: NodeBox) => (right ? b.height : b.width);
  const mid = (b: NodeBox) => across(b) + wide(b) / 2;
  const near = (b: NodeBox) => (right ? b.x : b.y), far = (b: NodeBox) => near(b) + (right ? b.width : b.height);
  const acrossOf = (p: Point) => (right ? p.y : p.x), alongOf = (p: Point) => (right ? p.x : p.y);
  // What a container holds is `flat`'s parts side by side across, `nodeGap` apart, each part's layers with gaps between
  // them, `nodeGap / 2` in from the border and past the header. Each child's part: its extent across, and its layer's
  // runs across free of boxes on each side, the gap to the next layer of the part or the container's padding.
  const inside = new Map<number, { lo: number; hi: number; first: boolean; last: boolean; before: number; after: number }>();
  for (const c of groups) {
    const vs = items.get(c)!, root = new Map(vs.map((v) => [v, v]));
    const find = (v: number): number => (root.get(v) === v ? v : find(root.get(v)!));
    for (const e of scopeEdges.get(c)!) { const w = how[e] as { a: number; b: number }; root.set(find(w.a), find(w.b)); }
    const bc = boxes[c]!, start = near(bc) + own(c)[0] + inset(c), end = far(bc) - inset(c);
    const part = new Map<number, number[]>();
    for (const v of vs) part.set(find(v), [...(part.get(find(v)) ?? []), v]);
    for (const members of part.values()) {
      let lo = Infinity, hi = -Infinity;
      for (const v of members) { lo = Math.min(lo, across(boxes[v]!)); hi = Math.max(hi, across(boxes[v]!) + wide(boxes[v]!)); }
      for (const e of scopeEdges.get(c)!) if (members.includes((how[e] as { a: number }).a)) for (const q of paths[e]!.points) { lo = Math.min(lo, acrossOf(q)); hi = Math.max(hi, acrossOf(q)); }
      // Layers by center along, which all nodes of one layer of a part share.
      const key = (v: number) => Math.round((near(boxes[v]!) + far(boxes[v]!)) * 512);
      const keys = [...new Set(members.map(key))].sort((p, q) => p - q);
      const from = keys.map(() => Infinity), to = keys.map(() => -Infinity);
      for (const v of members) { const k = keys.indexOf(key(v)); from[k] = Math.min(from[k]!, near(boxes[v]!)); to[k] = Math.max(to[k]!, far(boxes[v]!)); }
      for (const v of members) {
        const k = keys.indexOf(key(v)), [a, b] = [from[k]!, to[k]!];
        inside.set(v, { lo, hi, first: k === 0, last: k === keys.length - 1, before: k ? a - Math.min(STUB, (a - to[k - 1]!) / 3) : start, after: k < keys.length - 1 ? b + Math.min(STUB, (from[k + 1]! - b) / 3) : end });
      }
    }
  }
  /** Across coordinate `nodeGap / 4` out from the extent `lo`..`hi`, on the side nearer `a`; off the low side only at 0 or more. */
  const out = (lo: number, hi: number, a: number, keep = true) => (a < (lo + hi) / 2 && (keep || lo - nodeGap / 4 >= 0) ? lo - nodeGap / 4 : hi + nodeGap / 4);
  const beside = (b: NodeBox, a: number, keep = true) => out(across(b), across(b) + wide(b), a, keep);
  /**
   * The piece of a path from along `t`, a run across free of boxes next to `chain[0]`'s start side or far side, to the
   * border of the last of `chain`, each a child of the one before. Into each container on the way it goes beside the
   * container to the run past its header, or straight in through its far side, then beside the child's part to the run
   * next to the child's layer, so it crosses no header and no box. `a` is the across coordinate it comes from.
   */
  const into = (chain: readonly number[], toFar: boolean, a: number, t: number, from = 0): Point[] => {
    const pts: Point[] = [];
    for (let i = from; i + 1 < chain.length; i++) {
      const c = chain[i]!, v = chain[i + 1]!, bc = boxes[c]!, f = inside.get(v)!, edge = toFar ? f.last : f.first;
      let x = toFar ? (edge ? mid(boxes[v]!) : out(f.lo, f.hi, a)) : beside(bc, a, i > 0);
      pts.push(at(x, t));
      t = toFar ? far(bc) - inset(c) : near(bc) + own(c)[0] + inset(c);
      pts.push(at(x, t));
      if (!edge) {
        x = out(f.lo, f.hi, x);
        pts.push(at(x, t), at(x, (t = toFar ? f.after : f.before)));
      }
      a = x;
    }
    const e = boxes[chain.at(-1)!]!;
    pts.push(at(mid(e), t), at(mid(e), toFar ? far(e) : near(e)));
    return pts;
  };
  /** `points` less each point on the line through its two neighbors. */
  const trim = (points: Point[]): Point[] =>
    points.filter((q, i) => {
      const p = points[i - 1], r = points[i + 1];
      return !p || !r || !((p.x === q.x && q.x === r.x) || (p.y === q.y && q.y === r.y));
    });
  /** The children down from `v`'s ancestor `top` to `v`. */
  const down = (top: number, v: number) => { const out = [v]; while (v !== top) out.unshift((v = home(v))); return out; };
  ends.forEach(([a, b], e) => {
    const w = how[e]!;
    if (w === 'straight') paths[e] = a === b ? { points: selfLoop(boxes[a]!, right, nodeGap), reversed: false } : straight(boxes[a]!, boxes[b]!);
    else if (w === 'header') {
      // From the container's header line down to its descendant: straight down to a child in its part's first layer,
      // else beside that child's part.
      const [c, d] = depth[a]! < depth[b]! ? [a, b] : [b, a];
      const chain = down(c, d), v = chain[1]!, f = inside.get(v)!;
      const t = near(boxes[c]!) + own(c)[0], t1 = f.first ? t + inset(c) : f.before;
      const x = !f.first ? out(f.lo, f.hi, mid(boxes[d]!)) : v === d ? mid(boxes[d]!) : beside(boxes[v]!, mid(boxes[d]!));
      const points = trim([at(x, t), at(x, t1), ...into(chain, false, x, t1, 1)]);
      paths[e] = { points: c === a ? points : points.reverse(), reversed: false };
    } else {
      // The path between the scope's children ends with a run along the layers at each end; for a deeper end that run
      // goes `into` the child container instead.
      let points = paths[e]!.points.slice();
      const toFar = (p: Point, q: NodeBox) => alongOf(p) > near(q) + (far(q) - near(q)) / 2;
      if (w.a !== a) {
        const leg = into(down(w.a, a), toFar(points[0]!, boxes[w.a]!), acrossOf(points[2]!), alongOf(points[1]!));
        points = [...leg.reverse(), ...points.slice(2)];
      }
      if (w.b !== b) {
        const n = points.length;
        points = [...points.slice(0, n - 2), ...into(down(w.b, b), toFar(points[n - 1]!, boxes[w.b]!), acrossOf(points[n - 3]!), alongOf(points[n - 2]!))];
      }
      paths[e] = { points: trim(points), reversed: paths[e]!.reversed };
    }
  });
  const all = bounds(boxes, paths);
  const result: GraphLayout = {
    nodes: new Map(graph.nodes.map((node, v) => [node.id, boxes[v]!])),
    edges: new Map(graph.edges.map((edge, i) => [edge.id, paths[i]!])),
    parents: new Map(),
    width: Math.max(0, all.x1),
    height: Math.max(0, all.y1),
  };
  scopes.set(result, laid);
  return result;
}

/**
 * `layered` for checked input without fixed nodes or containers: each weakly connected part on its own, side by side.
 * `holds` are the containers among the nodes, sized by what they hold.
 */
function flat(graph: LayoutGraph, ends: readonly (readonly [number, number])[], right: boolean, nodeGap: number, layerGap: number, previous: GraphLayout | undefined, holds: ReadonlySet<number> = new Set(), lead = false): GraphLayout {
  const n = graph.nodes.length;
  const boxes: NodeBox[] = new Array(n), paths: EdgePath[] = new Array(ends.length), placed: { r: Bounds; part: Part }[] = [];
  const was = (v: number) => previous?.nodes.get(graph.nodes[v]!.id);
  // The whole graph's layer order, from the earlier across centers when there is a `previous`.
  let order: { g: Layering; rank: Float64Array; pinned: Uint8Array | undefined } | undefined;
  const ordered = () => {
    if (order) return order;
    const g = assignLayers(n, ends, breakCycles(n, ends));
    let height = 0;
    for (const l of g.layer) height = Math.max(height, l + 1);
    const before = previous && earlierOrder(graph, ends, g, previous, right);
    const rank = new Float64Array(g.size);
    for (const l of reduceCrossings(g, height, before?.seed, undefined, before?.pinned, leansOf(graph, ends, g, right))) l.forEach((v, i) => { rank[v] = i; });
    return (order = { g, rank, pinned: before?.pinned });
  };
  const whole = () => ordered().g, rank = () => ordered().rank;
  const lo = (r: Bounds) => (right ? r.y0 : r.x0), hi = (r: Bounds) => (right ? r.y1 : r.x1);
  const laid: { part: Part; layout: GraphLayout; at: Point | undefined; end: number | undefined }[] = [];
  for (const part of partsOf(n, ends)) {
    const same = previous !== undefined && joined(graph, ends, part, was, previous);
    const earlier = () => bounds(part.nodes.map((v) => was(v)!), part.edges.map((e) => previous!.edges.get(graph.edges[e]!.id)!));
    if (same && sized(graph, part.nodes, was)) {
      for (const v of part.nodes) boxes[v] = was(v)!;
      for (const e of part.edges) paths[e] = previous.edges.get(graph.edges[e]!.id)!;
      placed.push({ r: earlier(), part });
      continue;
    }
    const local = new Map(part.nodes.map((v, i) => [v, i]));
    // The part starts from its share of the whole graph's order, so its crossings are at most that order's.
    const seed = (own: Layering) => {
      const key = Float64Array.from(part.nodes, (v) => rank()[v]!);
      const full = new Float64Array(own.size);
      full.set(key);
      part.edges.forEach((e, i) => {
        const [a, b] = ends[e]!;
        for (let k = 0; k < Math.abs(whole().layer[b]! - whole().layer[a]!) - 1; k++) full[own.first[i]! + k] = rank()[whole().first[e]! + k]!;
      });
      return full;
    };
    const pinned = ordered().pinned;
    const layout = connected(
      { nodes: part.nodes.map((v) => graph.nodes[v]!), edges: part.edges.map((e) => graph.edges[e]!) },
      part.edges.map((e) => [local.get(ends[e]![0])!, local.get(ends[e]![1])!] as const), right, nodeGap, layerGap,
      { layer: part.nodes.map((v) => whole().layer[v]!), seed, pinned: pinned && Uint8Array.from(part.nodes, (v) => pinned[v]!) }, undefined, lead,
    );
    const old = part.nodes.filter((v) => was(v));
    const least = (key: 'x' | 'y', box: (v: number) => NodeBox) => old.reduce((m, v) => Math.min(m, box(v)[key]), Infinity);
    const mine = (v: number) => layout.nodes.get(graph.nodes[v]!.id)!;
    const at = old.length ? { x: least('x', (v) => was(v)!) - least('x', mine), y: least('y', (v) => was(v)!) - least('y', mine) } : undefined;
    // Only node sizes changed: the part keeps its place in the row, up to its earlier far side across (`end`). Not for a
    // resized container: an edit inside it does not reach the other parts.
    const push = same && sized(graph, part.nodes.filter((v) => holds.has(v)), was);
    laid.push({ part, layout, at, end: push ? hi(earlier()) : undefined });
  }
  const put = ({ part, layout }: (typeof laid)[number], d: Point) => {
    const move = (p: Point): Point => ({ x: p.x + d.x, y: p.y + d.y });
    for (const v of part.nodes) { const b = layout.nodes.get(graph.nodes[v]!.id)!; boxes[v] = { ...b, ...move(b) }; }
    for (const e of part.edges) { const p = layout.edges.get(graph.edges[e]!.id)!; paths[e] = { points: p.points.map(move), reversed: p.reversed }; }
    placed.push({ r: bounds(part.nodes.map((v) => boxes[v]!), part.edges.map((e) => paths[e]!)), part });
  };
  const across = (p: Point, d: number): Point => (right ? { x: p.x, y: p.y + d } : { x: p.x + d, y: p.y });
  /** Moves a placed part across the layers by `d`. */
  const shove = (q: (typeof placed)[number], d: number) => {
    for (const v of q.part.nodes) boxes[v] = { ...boxes[v]!, ...across(boxes[v]!, d) };
    for (const e of q.part.edges) paths[e] = { points: paths[e]!.points.map((p) => across(p, d)), reversed: paths[e]!.reversed };
    const [a, b] = [across({ x: q.r.x0, y: q.r.y0 }, d), across({ x: q.r.x1, y: q.r.y1 }, d)];
    q.r = { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  };
  const apart = (r: Bounds, q: Bounds) => r.x1 + nodeGap <= q.x0 || q.x1 + nodeGap <= r.x0 || r.y1 + nodeGap <= q.y0 || q.y1 + nodeGap <= r.y0;
  const rest = laid.filter((item) => {
    if (!item.at) return true;
    const { x, y } = item.at;
    if (x < 0 || y < 0) return true;
    const r = { x0: x, y0: y, x1: x + item.layout.width, y1: y + item.layout.height };
    const hits = placed.filter((q) => !apart(r, q.r));
    if (hits.length) {
      // A resized part that now reaches parts past its earlier far side pushes them, and every part past that side,
      // across by the same amount, so the row keeps its order. Anything else in its way sends it to the row end.
      const { end } = item;
      if (end === undefined || hits.some((q) => lo(q.r) < end)) return true;
      const d = hits.reduce((m, q) => Math.max(m, hi(r) + nodeGap - lo(q.r)), 0);
      for (const q of placed) if (lo(q.r) >= end) shove(q, d);
      for (const other of laid) {
        if (other === item || !other.at || (right ? other.at.y : other.at.x) < end) continue;
        other.at = across(other.at, d);
        if (other.end !== undefined) other.end += d;
      }
    }
    put(item, item.at);
    return false;
  });
  for (const item of rest) {
    const end = placed.reduce((m, { r }) => Math.max(m, hi(r) + nodeGap), 0);
    put(item, right ? { x: 0, y: end } : { x: end, y: 0 });
  }
  const all = bounds(boxes, paths);
  const nodes = new Map<Id, NodeBox>(graph.nodes.map((node, v) => [node.id, boxes[v]!]));
  const edges = new Map<EdgeId, EdgePath>(graph.edges.map((e, i) => [e.id, paths[i]!]));
  return keep(graph, { nodes, edges, parents: new Map(), width: Math.max(0, all.x1), height: Math.max(0, all.y1) });
}

interface Part { readonly nodes: number[]; readonly edges: number[] }

/**
 * The weakly connected parts of `ends` over `n` nodes, nodes and edges in input order. Smallest first, so the largest
 * part, the one an edit most often widens, has free space past its far side.
 */
function partsOf(n: number, ends: readonly (readonly [number, number])[]): Part[] {
  const root = Int32Array.from({ length: n }, (_, v) => v);
  const find = (v: number): number => { while (root[v] !== v) v = root[v] = root[root[v]!]!; return v; };
  for (const [a, b] of ends) root[find(a)] = find(b);
  const parts = new Map<number, Part>();
  for (let v = 0; v < n; v++) { const r = find(v); if (!parts.has(r)) parts.set(r, { nodes: [], edges: [] }); parts.get(r)!.nodes.push(v); }
  ends.forEach(([a], e) => parts.get(find(a))!.edges.push(e));
  return [...parts.values()].sort((p, q) => p.nodes.length - q.nodes.length);
}

/**
 * The first order of `flat`'s whole graph `g` from `previous`: each old node's earlier across center, and each dummy of
 * an edge that keeps its id, direction and span where its earlier path ran along that layer, NaN for the rest. The old
 * nodes are pinned.
 */
function earlierOrder(graph: LayoutGraph, ends: readonly (readonly [number, number])[], g: Layering, previous: GraphLayout, right: boolean) {
  const seed = new Float64Array(g.size).fill(NaN), pinned = new Uint8Array(g.size);
  graph.nodes.forEach((node, v) => {
    const b = previous.nodes.get(node.id);
    if (b) { seed[v] = right ? b.y + b.height / 2 : b.x + b.width / 2; pinned[v] = 1; }
  });
  graph.edges.forEach((edge, e) => {
    const p = previous.edges.get(edge.id), [a, b] = ends[e]!, span = g.layer[b]! - g.layer[a]!;
    if (!p || p.reversed !== span < 0 || p.points.length !== 2 * Math.abs(span) + 2) return;
    const down = p.reversed ? p.points.slice().reverse() : p.points;
    for (let k = 0; k + 1 < Math.abs(span); k++) seed[g.first[e]! + k] = right ? down[2 * k + 2]!.y : down[2 * k + 2]!.x;
  });
  return { seed, pinned };
}

/** Whether each node of `part` has an earlier box (`was`) and each edge's earlier path joins those boxes. */
function joined(graph: LayoutGraph, ends: readonly (readonly [number, number])[], part: Part, was: (v: number) => NodeBox | undefined, previous: GraphLayout): boolean {
  return part.nodes.every((v) => was(v) !== undefined) && part.edges.every((e) => {
    const edge = graph.edges[e]!, p = previous.edges.get(edge.id), [a, b] = ends[e]!;
    return p !== undefined && looks.get(previous)?.get(edge.id) === lookOf(edge, graph.nodes[a], graph.nodes[b]) && onBorder(was(a)!, p.points[0]) && onBorder(was(b)!, p.points.at(-1));
  });
}

/** Whether each of `nodes` has its earlier box's size; the boxes exist (`joined`). */
const sized = (graph: LayoutGraph, nodes: readonly number[], was: (v: number) => NodeBox | undefined) =>
  nodes.every((v) => was(v)!.width === graph.nodes[v]!.width && was(v)!.height === graph.nodes[v]!.height);

/** Whether `previous` can keep `part`: `joined` and `sized`. */
const kept = (graph: LayoutGraph, ends: readonly (readonly [number, number])[], part: Part, was: (v: number) => NodeBox | undefined, previous: GraphLayout) =>
  joined(graph, ends, part, was, previous) && sized(graph, part.nodes, was);

/** A lane root's layout in its bands' frames (`inLanes`), kept for the next `previous`, and each node's lane id. */
interface Banded extends GraphLayout {
  readonly lane: ReadonlyMap<Id, Id | undefined>;
}

/**
 * The root scope of a layout with lanes (`nested`): `band[v]` is node v's band, 0 for no lane, and `lane[k]` band k's
 * lane id. Each weakly connected part is laid out by `connected` with its layers ordered band by band, and in each band
 * the parts' pieces then sit side by side `nodeGap` apart, smallest part first. The bands follow one another across
 * the layers in key order, each `nodeGap / 2` around what it holds and at least `across[k]` wide, and the first layer
 * starts `header + nodeGap / 2` in. `bands[k]` is band k's box, as long as the whole layout along the layers.
 *
 * With `previous`, `flat`'s rule holds in each band: a part whose nodes keep their size and lane and whose edges keep
 * their id and ends keeps its place, and another part is laid out again and keeps the earlier place of its old nodes
 * in a band where that place is free, else goes past the band's other parts. It is not seeded with the earlier order:
 * on seeded lane graphs that flipped more same-row pairs of old nodes than laying the part out afresh.
 */
function inLanes(graph: LayoutGraph, ends: readonly (readonly [number, number])[], band: Int32Array, lane: readonly (Id | undefined)[], across: Float64Array, header: number, right: boolean, nodeGap: number, layerGap: number, previous: Banded | undefined) {
  const n = graph.nodes.length, pad = nodeGap / 2, id = (v: number) => graph.nodes[v]!.id;
  const lo = (b: NodeBox) => (right ? b.y : b.x), wide = (b: NodeBox) => (right ? b.height : b.width);
  const move = (p: Point, a: number, t: number): Point => (right ? { x: p.x + t, y: p.y + a } : { x: p.x + a, y: p.y + t });
  // Point i of edge e's path is in the band of the edge's upper end (`connected`), but for the two of the run along its
  // lower end. Points 2k and 2k + 1 are one run along the layers.
  const bandAt = (e: number, path: EdgePath, i: number) => {
    const [a, b] = ends[e]!;
    return band[path.reversed ? (i <= 1 ? a : b) : i >= path.points.length - 2 ? b : a]!;
  };
  const was = (v: number) => (previous?.lane.get(id(v)) === lane[band[v]!] ? previous?.nodes.get(id(v)) : undefined);
  const boxes: NodeBox[] = new Array(n), paths: EdgePath[] = new Array(ends.length);
  const placed: [number, number][][] = Array.from(across, () => []);
  /** The part's extent across in each band it is in. */
  const extent = (part: Part) => {
    const out = new Map<number, [number, number]>();
    const add = (k: number, a: number, b: number) => { const s = out.get(k); out.set(k, s ? [Math.min(s[0], a), Math.max(s[1], b)] : [a, b]); };
    for (const v of part.nodes) add(band[v]!, lo(boxes[v]!), lo(boxes[v]!) + wide(boxes[v]!));
    for (const e of part.edges) paths[e]!.points.forEach((p, i) => add(bandAt(e, paths[e]!, i), right ? p.y : p.x, right ? p.y : p.x));
    return out;
  };
  /**
   * In each band where the part has at most one node per layer, every node moves across onto the widest one's center
   * line, the dummies in its layer and band with it, so an edge between two of them is straight.
   */
  const column = (part: Part) => {
    const along = (b: NodeBox): [number, number] => (right ? [b.x, b.x + b.width] : [b.y, b.y + b.height]);
    const byBand = new Map<number, number[]>();
    for (const v of part.nodes) byBand.set(band[v]!, [...(byBand.get(band[v]!) ?? []), v]);
    const shift = new Map<number, { lo: number; hi: number; d: number }[]>();
    for (const [k, vs] of byBand) {
      if (vs.length < 2) continue;
      const rows = vs.map((v) => along(boxes[v]!)).sort((p, q) => p[0] - q[0]);
      if (rows.some((r, i) => i > 0 && r[0] < rows[i - 1]![1])) continue;
      const w = (v: number) => wide(boxes[v]!);
      const top = vs.reduce((m, v) => (w(v) > w(m) ? v : m));
      const c = lo(boxes[top]!) + w(top) / 2;
      shift.set(k, vs.map((v) => {
        const d = c - lo(boxes[v]!) - w(v) / 2;
        boxes[v] = { ...boxes[v]!, ...move(boxes[v]!, d, 0) };
        const [a, b] = along(boxes[v]!);
        return { lo: a, hi: b, d };
      }));
    }
    if (!shift.size) return;
    for (const e of part.edges) {
      const p = paths[e]!;
      // A run along the layers moves with the node row it meets.
      const d = (q: Point, i: number) => {
        const [s, t] = [right ? q.x : q.y, right ? p.points[i ^ 1]!.x : p.points[i ^ 1]!.y];
        return shift.get(bandAt(e, p, i))?.find((r) => Math.max(s, t) >= r.lo && Math.min(s, t) <= r.hi)?.d ?? 0;
      };
      paths[e] = { points: p.points.map((q, i) => move(q, d(q, i), 0)), reversed: p.reversed };
    }
  };
  const laid: { part: Part; span: Map<number, [number, number]>; at: Map<number, number>; d: Map<number, number> }[] = [];
  for (const part of partsOf(n, ends)) {
    if (previous && kept(graph, ends, part, was, previous)) {
      for (const v of part.nodes) boxes[v] = was(v)!;
      for (const e of part.edges) paths[e] = previous.edges.get(graph.edges[e]!.id)!;
      for (const [k, s] of extent(part)) placed[k]!.push(s);
      continue;
    }
    const local = new Map(part.nodes.map((v, i) => [v, i]));
    const layout = connected(
      { nodes: part.nodes.map((v) => graph.nodes[v]!), edges: part.edges.map((e) => graph.edges[e]!) },
      part.edges.map((e) => [local.get(ends[e]![0])!, local.get(ends[e]![1])!] as const), right, nodeGap, layerGap, undefined,
      Int32Array.from(part.nodes, (v) => band[v]!),
    );
    for (const v of part.nodes) boxes[v] = layout.nodes.get(id(v))!;
    for (const e of part.edges) paths[e] = layout.edges.get(graph.edges[e]!.id)!;
    column(part);
    // The earlier place in a band: how far its old nodes there were from where they are now.
    const least = new Map<number, [number, number]>();
    for (const v of part.nodes) {
      const b = was(v), s = least.get(band[v]!) ?? [Infinity, Infinity];
      if (b) least.set(band[v]!, [Math.min(s[0], lo(b)), Math.min(s[1], lo(boxes[v]!))]);
    }
    laid.push({ part, span: extent(part), at: new Map([...least].map(([k, [p, q]]) => [k, p - q])), d: new Map() });
  }
  const free = (k: number, a: number, b: number) => a >= 0 && placed[k]!.every(([p, q]) => b + nodeGap <= p || q + nodeGap <= a);
  for (const { span, at, d } of laid) {
    for (const [k, [a, b]] of span) {
      const t = at.get(k);
      if (t !== undefined && free(k, a + t, b + t)) { d.set(k, t); placed[k]!.push([a + t, b + t]); }
    }
  }
  for (const { span, d } of laid) {
    for (const [k, [a, b]] of span) {
      if (d.has(k)) continue;
      const end = placed[k]!.reduce((m, [, q]) => Math.max(m, q + nodeGap), 0);
      d.set(k, end - a);
      placed[k]!.push([end, end + b - a]);
    }
  }
  for (const { part, d } of laid) {
    for (const v of part.nodes) boxes[v] = { ...boxes[v]!, ...move(boxes[v]!, d.get(band[v]!)!, 0) };
    for (const e of part.edges) { const p = paths[e]!; paths[e] = { points: p.points.map((q, i) => move(q, d.get(bandAt(e, p, i))!, 0)), reversed: p.reversed }; }
  }
  const nodes = (at: (v: number) => NodeBox) => new Map(graph.nodes.map((node, v) => [node.id, at(v)]));
  const edges = (at: (e: number) => EdgePath) => new Map(graph.edges.map((edge, e) => [edge.id, at(e)]));
  const inner = bounds(boxes, paths);
  const local: Banded = keep(graph, { nodes: nodes((v) => boxes[v]!), edges: edges((e) => paths[e]!), parents: new Map(), width: inner.x1, height: inner.y1, lane: new Map(graph.nodes.map((node, v) => [node.id, lane[band[v]!]])) });

  const start: number[] = [], size: number[] = [];
  let cursor = 0, length = 0;
  placed.forEach((spans, k) => {
    size[k] = spans.length ? Math.max(across[k]!, spans.reduce((m, [, q]) => Math.max(m, q), 0) + 2 * pad) : 0;
    start[k] = cursor;
    cursor += size[k]!;
  });
  for (const b of boxes) length = Math.max(length, right ? b.x + b.width : b.y + b.height);
  const t = header + pad, long = t + length + pad;
  const out = (p: Point, k: number) => move(p, start[k]! + pad, t);
  const bands = size.map((s, k) => (right ? { x: 0, y: start[k]!, width: long, height: s } : { x: start[k]!, y: 0, width: s, height: long }));
  return {
    nodes: nodes((v) => ({ ...boxes[v]!, ...out(boxes[v]!, band[v]!) })),
    edges: edges((e) => ({ points: paths[e]!.points.map((p, i) => out(p, bandAt(e, paths[e]!, i))), reversed: paths[e]!.reversed })),
    bands,
    local,
  };
}

/**
 * Where each turn of one gap, from across `x` to `next`, runs across: its place along the layers in the gap's `size`.
 * Turns that go the same way and leave one end (`from`) or reach one end (`to`) share a track, the end with more of
 * them deciding, so such lines run as one and part at a T. Tracks toward higher across coordinates come first, the
 * farther along that axis the earlier, then the others, the nearer the earlier, so two tracks cross only where their
 * ends swap order. A track whose line comes down where another's line goes down to the next layer comes before it, so
 * the two do not run along one line (where such pairs ask for both orders, the earlier one first). Tracks that do not
 * reach each other share a place. The places are spread evenly, `STUB` from both layers where `size` allows.
 */
function channel(turns: readonly { readonly x: number; readonly next: number; readonly from: string; readonly to: string }[], size: number): number[] {
  const count = new Map<string, number>();
  for (const t of turns) for (const k of [t.from, t.to]) count.set(k, (count.get(k) ?? 0) + 1);
  interface Track { readonly up: boolean; x: number; lo: number; hi: number; readonly down: number[]; readonly out: number[] }
  const byKey = new Map<string, Track>();
  const mine = turns.map((t) => {
    const key = count.get(t.to)! > count.get(t.from)! ? t.to : t.from, up = t.next > t.x;
    let r = byKey.get(key);
    if (!r) byKey.set(key, (r = { up, x: t.x, lo: Infinity, hi: -Infinity, down: [], out: [] }));
    r.x = (up ? Math.min : Math.max)(r.x, t.x);
    r.lo = Math.min(r.lo, t.x, t.next);
    r.hi = Math.max(r.hi, t.x, t.next);
    r.down.push(t.x);
    r.out.push(t.next);
    return r;
  });
  const list = [...byKey.values()].sort((p, q) => Number(q.up) - Number(p.up) || (p.up ? -1 : 1) * (p.x - q.x));
  // after[i]: the tracks that come after track i because one of its lines comes down where one of theirs goes on down.
  const after = list.map(() => new Set<number>()), wait = new Int32Array(list.length);
  const out = list.flatMap((t, j) => t.out.map((x) => [x, j] as const)).sort((p, q) => p[0] - q[0]);
  list.forEach((t, i) => {
    for (const x of t.down) {
      let k = 0;
      for (let hi = out.length; k < hi; ) { const m = (k + hi) >> 1; if (out[m]![0] <= x - CLEAR) k = m + 1; else hi = m; }
      for (; k < out.length && out[k]![0] < x + CLEAR; k++) { const j = out[k]![1]; if (j !== i && !after[i]!.has(j)) { after[i]!.add(j); wait[j]!++; } }
    }
  });
  const level = new Map<Track, number>(), done: Track[] = [];
  let levels = 0;
  while (done.length < list.length) {
    let i = list.findIndex((t, j) => !level.has(t) && !wait[j]);
    if (i < 0) i = list.findIndex((t) => !level.has(t));
    const t = list[i]!;
    const at = done.reduce((m, q) => (q.lo < t.hi + CLEAR && t.lo < q.hi + CLEAR ? Math.max(m, level.get(q)! + 1) : m), 0);
    level.set(t, at);
    done.push(t);
    levels = Math.max(levels, at + 1);
    for (const j of after[i]!) wait[j]!--;
  }
  const edge = Math.max(size / (levels + 1), Math.min(STUB, size / 3));
  return mine.map((t) => (levels < 2 ? size / 2 : edge + ((size - 2 * edge) * level.get(t)!) / (levels - 1)));
}

/**
 * A part's share of the whole graph's layering and order (`flat`): the layer of each of its nodes, its first order by
 * node and dummy (`seed`), and with `previous` its old nodes, which keep that order (`reduceCrossings`).
 */
interface Share {
  readonly layer: readonly number[];
  readonly seed: (g: Layering) => Float64Array;
  readonly pinned: Uint8Array | undefined;
}

/**
 * `layered` for one weakly connected part, already checked, with its left and top at 0, from its `share` of the whole
 * graph when there is one. With `band` (node v's band, `band[v]`) each layer is ordered band by band, a dummy in the
 * band of its edge's upper end, so `inLanes` can move each band's nodes and dummies on their own.
 */
function connected(graph: LayoutGraph, ends: readonly (readonly [number, number])[], right: boolean, nodeGap: number, layerGap: number, share: Share | undefined, band?: Int32Array, lead = false): GraphLayout {
  const n = graph.nodes.length;
  // `across` runs along a layer, `along` from layer to layer: width and height when layers stack down.
  const across = Float64Array.from(graph.nodes, (node) => (right ? node.height : node.width));
  const along = Float64Array.from(graph.nodes, (node) => (right ? node.width : node.height));
  const reversed = breakCycles(n, ends);
  const g = assignLayers(n, ends, reversed, share?.layer);
  let height = 0;
  for (const l of g.layer) height = Math.max(height, l + 1);
  let key: Int32Array | undefined;
  if (band) {
    key = new Int32Array(g.size);
    key.set(band);
    ends.forEach(([a, b], i) => { for (let k = 0, d = g.first[i]!; d >= 0 && k < Math.abs(g.layer[b]! - g.layer[a]!) - 1; k++) key![d + k] = key![reversed[i] ? b : a]!; });
  }
  const layers = reduceCrossings(g, height, share?.seed(g), key, share?.pinned, leansOf(graph, ends, g, right));
  const half = (v: number) => (v < n ? across[v]! / 2 : 0);
  const x = assignCoordinates(layers, g, n, (u, v) => half(u) + half(v) + nodeGap);
  // With `lead` each layer moves across to start at 0, keeping its own spacing.
  if (lead) for (const l of layers) { let m = Infinity; for (const v of l) m = Math.min(m, x[v]! - half(v)); for (const v of l) x[v]! -= m; }

  let left = Infinity;
  for (let v = 0; v < g.size; v++) left = Math.min(left, x[v]! - half(v));
  const thick = new Float64Array(height), start = new Float64Array(height);
  for (let v = 0; v < n; v++) thick[g.layer[v]!] = Math.max(thick[g.layer[v]!]!, along[v]!);
  for (let l = 1; l < height; l++) start[l] = start[l - 1]! + thick[l - 1]! + layerGap;

  const point = right ? (a: number, t: number): Point => ({ x: t, y: a }) : (a: number, t: number): Point => ({ x: a, y: t });
  let width = 0, extent = 0;
  const reach = (p: Point) => { width = Math.max(width, p.x); extent = Math.max(extent, p.y); return p; };
  const boxes: NodeBox[] = [];
  const nodes = new Map<Id, NodeBox>();
  graph.nodes.forEach((node, v) => {
    const l = g.layer[v]!;
    const corner = point(x[v]! - left - half(v), start[l]! + (thick[l]! - along[v]!) / 2);
    reach({ x: corner.x + node.width, y: corner.y + node.height });
    const box = { x: corner.x, y: corner.y, width: node.width, height: node.height };
    boxes.push(box);
    nodes.set(node.id, box);
  });
  // Node edge midpoints: `a` across, `t` along. Top and bottom of the box when layers stack down.
  const near = (v: number) => (right ? boxes[v]!.x : boxes[v]!.y);
  const far = (v: number) => near(v) + along[v]!;
  const center = (v: number) => x[v]! - left;

  // Each edge runs straight along the layers at its upper end, at each dummy and at its lower end, and turns across in
  // the gap below a layer on a track (`channel`).
  const runs = ends.map(([a, b], i) => {
    if (a === b) return [];
    const [u, w] = reversed[i] ? [b, a] : [a, b];
    const run = [u];
    for (let d = g.first[i]!, l = g.layer[u]! + 1; l < g.layer[w]!; l++, d++) run.push(d);
    run.push(w);
    return run;
  });
  // A node's ends on its far and near side: one point per kind there (`apart`: into the node or out of it, and the
  // edge's look), side by side in the order of where their edges go next.
  /** The port of edge i's upper or lower end, given one on a side of that node. */
  const portAt = (i: number, upper: boolean) => {
    const e = graph.edges[i]!, source = upper === !reversed[i];
    return portOf(graph.nodes[ends[i]![source ? 0 : 1]]!.ports, source ? e.sourcePort : e.targetPort);
  };
  const kinds = runs.map((_, i) => [true, false].map((upper) => `${upper === !reversed[i] ? 'o' : 'i'}${graph.edges[i]!.look ?? ''}${portAt(i, upper)?.id ?? ''}`) as [string, string]);
  const sides = new Map<number, Map<string, { sum: number; n: number; at: number }>>();
  const port = runs.map((run, i) => (run.length ? [true, false].map((upper) => {
    const v = run[upper ? 0 : run.length - 1]!, s = 2 * v + (upper ? 1 : 0), k = kinds[i]![upper ? 0 : 1], p = portAt(i, upper);
    // A port on the side the run meets is the end's point; `attachPorts` leads the run around to one on another side.
    if (p && sideOf(p) === (right ? 0 : 1) + (upper ? 0 : 2)) return { sum: 0, n: 0, at: center(v) + (shareOf(p) - 0.5) * across[v]! };
    let m = sides.get(s);
    if (!m) sides.set(s, (m = new Map()));
    let e = m.get(k);
    if (!e) m.set(k, (e = { sum: 0, n: 0, at: 0 }));
    e.sum += center(run[upper ? 1 : run.length - 2]!);
    e.n++;
    return e;
  }) : []));
  for (const [s, m] of sides) {
    const v = s >> 1, list = [...m.values()].sort((p, q) => p.sum / p.n - q.sum / q.n);
    spread(center(v) - across[v]! / 2, center(v) + across[v]! / 2, list.length).forEach((a, k) => { list[k]!.at = a; });
  }
  /** The across coordinate of the run along the layers at `run[k]`: its end's point at a node, the dummy's center else. */
  const xs = (run: readonly number[], i: number, k: number) => (k === 0 ? port[i]![0]!.at : k === run.length - 1 ? port[i]![1]!.at : center(run[k]!));
  // The turns of each gap, by the ends they leave from and go to: a vertex, the way and, at a node, the kind of end.
  interface Turn { readonly i: number; readonly k: number; readonly x: number; readonly next: number; readonly from: string; readonly to: string }
  const turns: Turn[][] = Array.from({ length: height }, () => []);
  runs.forEach((run, i) => {
    for (let k = 0; k + 1 < run.length; k++) {
      const x = xs(run, i, k), next = xs(run, i, k + 1), way = next > x ? '+' : '-';
      if (next !== x) turns[g.layer[run[k]!]!]!.push({ i, k, x, next, from: `${way}${run[k]} ${k ? '' : kinds[i]![0]}`, to: `${way}/${run[k + 1]} ${k + 2 < run.length ? '' : kinds[i]![1]}` });
    }
  });
  const tracks = runs.map((run): number[] => new Array(Math.max(0, run.length - 1)));
  turns.forEach((ts, l) => channel(ts, layerGap).forEach((t, j) => { tracks[ts[j]!.i]![ts[j]!.k] = start[l]! + thick[l]! + t; }));
  const trackOf = (run: readonly number[], i: number, k: number) => tracks[i]![k] ?? start[g.layer[run[k]!]!]! + thick[g.layer[run[k]!]!]! + layerGap / 2;
  const edges = new Map<EdgeId, EdgePath>();
  graph.edges.forEach((e, i) => {
    const run = runs[i]!;
    let points: Point[];
    if (!run.length) points = selfLoop(boxes[ends[i]![0]]!, right, nodeGap);
    else {
      points = [point(xs(run, i, 0), far(run[0]!))];
      for (let k = 0; k + 1 < run.length; k++) { const t = trackOf(run, i, k); points.push(point(xs(run, i, k), t), point(xs(run, i, k + 1), t)); }
      points.push(point(xs(run, i, run.length - 1), near(run.at(-1)!)));
      if (reversed[i]) points.reverse();
    }
    for (const p of points) reach(p);
    edges.set(e.id, { points, reversed: reversed[i] === 1 });
  });
  return { nodes, edges, parents: new Map(), width, height: extent };
}

/**
 * A self loop leaves and re-enters the box's far side along the layer, inside half the node gap: at a third and two
 * thirds of the side, or `spread`'s two points where those are closer than `END_GAP`.
 */
export function selfLoop(b: NodeBox, right: boolean, nodeGap: number): Point[] {
  const [side, t, along] = right ? [b.y + b.height, b.x, b.width] : [b.x + b.width, b.y, b.height];
  const out = side + nodeGap / 2;
  const point = (a: number, s: number): Point => (right ? { x: s, y: a } : { x: a, y: s });
  const [p, q] = along / 3 >= END_GAP ? [t + along / 3, t + (2 * along) / 3] : spread(t, t + along, 2) as [number, number];
  return [point(side, p), point(out, p), point(out, q), point(side, q)];
}

/**
 * Fixed nodes keep their corner and stay out of the layering. The other nodes and the edges between them are laid out
 * as a graph of their own. A weakly connected part of it with a box that would overlap a fixed box moves along the
 * layers to start one layer gap past the farthest fixed box, or `nodeGap` past a part already there, so no laid out
 * node lands on a fixed one and the other parts stay. A container moves with what it holds, and with lanes the whole
 * laid out graph moves as one part. An edge with a fixed end runs between border midpoints, off the far side of the
 * end whose center comes first along the layers onto the near side of the other, turning across halfway along; it
 * knows only its two boxes, so it may cross others. `width` and
 * `height` reach from `min(0, least coordinate)` to the far edge.
 */
function aroundFixed(graph: LayoutGraph, fixed: readonly (Point | undefined)[], ends: readonly (readonly [number, number])[], options: LayeredOptions & Required<Pick<LayeredOptions, 'direction' | 'nodeGap' | 'layerGap'>>): GraphLayout {
  const right = options.direction === 'right', { nodeGap } = options;
  const free = (e: number) => !fixed[ends[e]![0]] && !fixed[ends[e]![1]];
  const loose = graph.nodes.filter((_, v) => !fixed[v]), looseEdges = graph.edges.filter((_, e) => free(e));
  const auto = layered({ nodes: loose, edges: looseEdges }, options);
  const pinned = graph.nodes.flatMap((node, v) => { const p = fixed[v]; return p ? [{ x: p.x, y: p.y, width: node.width, height: node.height }] : []; });
  const overlap = (a: NodeBox, b: NodeBox) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  // Each weakly connected part moves on its own, a container with what it holds: the link from each node to its
  // nearest container joins them, so a block is a part of the root's layout. Lanes abut, so with lanes all is one block.
  const at = new Map(loose.map((v, i) => [v.id, i]));
  const links = looseEdges.map((e) => [at.get(e.source)!, at.get(e.target)!] as const);
  const h = options.container && hierarchy({ nodes: loose, edges: looseEdges }, at, options.container);
  const blocks = h && h.kind.includes(LANE)
    ? [{ nodes: loose.map((_, i) => i), edges: looseEdges.map((_, e) => e) }]
    : partsOf(loose.length, h ? [...links, ...[...h.owner].flatMap((o, v) => (o >= 0 ? [[v, o] as const] : []))] : links)
      .map((p) => ({ nodes: p.nodes, edges: p.edges.filter((e) => e < links.length) }));
  const from = (r: Bounds) => (right ? r.x0 : r.y0), to = (r: Bounds) => (right ? r.x1 : r.y1);
  const along = (p: Point, d: number): Point => (right ? { x: p.x + d, y: p.y } : { x: p.x, y: p.y + d });
  const moved = (r: Bounds, d: number): Bounds => (right ? { ...r, x0: r.x0 + d, x1: r.x1 + d } : { ...r, y0: r.y0 + d, y1: r.y1 + d });
  const apart = (r: Bounds, q: Bounds) => r.x1 + nodeGap <= q.x0 || q.x1 + nodeGap <= r.x0 || r.y1 + nodeGap <= q.y0 || q.y1 + nodeGap <= r.y0;
  const start = pinned.reduce((m, p) => Math.max(m, right ? p.x + p.width : p.y + p.height), -Infinity) + options.layerGap;
  // Limit: every laid out box against every fixed box, O(free x fixed); an interval index if larger graphs need it.
  const hit = blocks.map((b) => b.nodes.some((i) => pinned.some((p) => overlap(auto.nodes.get(loose[i]!.id)!, p))));
  const spans = blocks.map((b) => bounds(b.nodes.map((i) => auto.nodes.get(loose[i]!.id)!), b.edges.map((e) => auto.edges.get(looseEdges[e]!.id)!)));
  const placed = spans.filter((_, k) => !hit[k]);
  const shift = new Map<Id, number>();
  blocks.forEach((b, k) => {
    if (!hit[k]) return;
    // Past the farthest fixed box, and past any part already there.
    const r = spans[k]!;
    let d = start - from(r);
    for (let q; (q = placed.find((q) => !apart(moved(r, d), q))); ) d = to(q) + nodeGap - from(r);
    placed.push(moved(r, d));
    for (const i of b.nodes) shift.set(loose[i]!.id, d);
  });
  const move = (id: Id, p: Point): Point => along(p, shift.get(id) ?? 0);

  const nodes = new Map<Id, NodeBox>();
  let k = 0;
  graph.nodes.forEach((node, v) => {
    if (fixed[v]) nodes.set(node.id, pinned[k++]!);
    else { const b = auto.nodes.get(node.id)!; nodes.set(node.id, { ...b, ...move(node.id, b) }); }
  });
  const lead = (b: NodeBox) => (right ? b.x + b.width / 2 : b.y + b.height / 2);
  const mid = (b: NodeBox, far: boolean): Point =>
    (right ? { x: far ? b.x + b.width : b.x, y: b.y + b.height / 2 } : { x: b.x + b.width / 2, y: far ? b.y + b.height : b.y });
  const edges = new Map<EdgeId, EdgePath>();
  graph.edges.forEach((e, i) => {
    if (free(i)) { const p = auto.edges.get(e.id)!; edges.set(e.id, { points: p.points.map((q) => move(e.source, q)), reversed: p.reversed }); return; }
    const s = nodes.get(e.source)!, t = nodes.get(e.target)!;
    const forward = lead(s) <= lead(t);
    const [p, q] = [mid(s, forward), mid(t, !forward)];
    const turn = (right ? p.x + q.x : p.y + q.y) / 2;
    const bend = right ? [{ x: turn, y: p.y }, { x: turn, y: q.y }] : [{ x: p.x, y: turn }, { x: q.x, y: turn }];
    edges.set(e.id, { points: e.source === e.target ? selfLoop(s, right, options.nodeGap) : (right ? p.y === q.y : p.x === q.x) ? [p, q] : [p, ...bend, q], reversed: false });
  });

  let x0 = 0, y0 = 0, x1 = 0, y1 = 0;
  const reach = (p: Point) => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); };
  for (const b of nodes.values()) { reach(b); reach({ x: b.x + b.width, y: b.y + b.height }); }
  for (const p of edges.values()) p.points.forEach(reach);
  const result = { nodes, edges, parents: new Map(), width: x1 - x0, height: y1 - y0 };
  // The free part's containers start from their own earlier layouts the next time, as without fixed nodes.
  const inner = scopes.get(auto);
  if (inner) scopes.set(result, inner);
  return result;
}
