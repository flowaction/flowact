/**
 * The sankey layout, without the DOM. `sankeyOrder` reads the links once: each node's column and an order inside each
 * column that crosses few links. `sankeyPlace` puts the nodes and links in a box at a size. The same input gives the
 * same layout: every sort breaks ties by an earlier order.
 */
import type { Box } from '../plot/draw.ts';

/**
 * Which column a node takes: its longest path from a node without links in (`left`), to one without links out
 * (`right`), `left` with every end node in the last column (`justify`), or `left` with every start node next to its
 * nearest target (`center`).
 */
export type SankeyAlign = 'left' | 'right' | 'justify' | 'center';

/** Links over nodes 0 to `nodes - 1`, one entry per link in each list. */
export interface SankeyLinks {
  readonly nodes: number;
  readonly source: readonly number[];
  readonly target: readonly number[];
  readonly value: readonly number[];
}

export interface SankeyOrder {
  /**
   * Each column's vertices, top to bottom. A vertex below `nodes` is a node; one above is the place a link holds in a
   * column it crosses, so no node sits in its way.
   */
  readonly columns: readonly (readonly number[])[];
  /** Per vertex, its column. */
  readonly column: Int32Array;
  /** Per link, the vertices it passes from its source to its target. */
  readonly routes: readonly (readonly number[])[];
  /** Per node, the totals of its links in and out. */
  readonly incoming: Float64Array;
  readonly outgoing: Float64Array;
}

/** Vertices and links in a box: every vertex `width` wide, each link as thick all along. */
export interface SankeyPlaced {
  readonly width: number;
  /** Per vertex, its left x, top y, and height; a link's place in a column is as tall as the link is thick. */
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly height: Float64Array;
  /** Per link, its thickness and its top y where it leaves its source and arrives at its target. Between, it runs along the tops of its places. */
  readonly thickness: Float64Array;
  readonly sy: Float64Array;
  readonly ty: Float64Array;
}

/** The links of each node by index: out of it and into it. */
function adjacency(l: SankeyLinks): { outs: number[][]; ins: number[][] } {
  const outs: number[][] = Array.from({ length: l.nodes }, () => []);
  const ins: number[][] = Array.from({ length: l.nodes }, () => []);
  l.source.forEach((s, e) => {
    outs[s]!.push(e);
    ins[l.target[e]!]!.push(e);
  });
  return { outs, ins };
}

/**
 * The nodes in an order where each comes after its sources, or a cycle: its nodes from the earliest one, which repeats
 * at the end.
 */
function topology(l: SankeyLinks, outs: readonly number[][], ins: readonly number[][]): { readonly order: number[] } | { readonly cycle: number[] } {
  const left = Int32Array.from(ins, (e) => e.length);
  const order: number[] = [];
  for (let v = 0; v < l.nodes; v++) if (left[v] === 0) order.push(v);
  for (let i = 0; i < order.length; i++) for (const e of outs[order[i]!]!) if (--left[l.target[e]!]! === 0) order.push(l.target[e]!);
  if (order.length === l.nodes) return { order };
  // Each node still left has a link in from another node left, so walking those links back comes round to a node seen.
  const back = (v: number): number => l.source[ins[v]!.find((e) => left[l.source[e]!]! > 0)!]!;
  const path: number[] = [];
  let v = left.findIndex((k) => k > 0);
  while (!path.includes(v)) path.push(v), (v = back(v));
  const ring = path.slice(path.indexOf(v)).reverse();
  const start = ring.indexOf(Math.min(...ring));
  const cycle = [...ring.slice(start), ...ring.slice(0, start)];
  return { cycle: [...cycle, cycle[0]!] };
}

/** Crossings between two neighbouring layers, each weighted by the product of the two weights (Barth et al. 2004). */
function crossings(north: readonly number[], down: readonly (readonly [number, number])[][], pos: Int32Array, southSize: number): number {
  const tree = new Float64Array(southSize + 1);
  let total = 0;
  let inserted = 0;
  for (const u of north) {
    for (const [v, w] of [...down[u]!].sort((a, b) => pos[a[0]]! - pos[b[0]]!)) {
      let atOrAbove = 0;
      for (let i = pos[v]! + 1; i > 0; i -= i & -i) atOrAbove += tree[i]!;
      total += w * (inserted - atOrAbove);
      for (let i = pos[v]! + 1; i <= southSize; i += i & -i) tree[i]! += w;
      inserted += w;
    }
  }
  return total;
}

/**
 * `layer` sorted by the value-weighted mean place of each node's neighbours on `side`, ties in the old order. A node
 * without neighbours there keeps its slot.
 */
function sweep(layer: readonly number[], side: readonly (readonly [number, number])[][], pos: Int32Array): number[] {
  const key = layer.map((v) => {
    const near = side[v]!;
    if (near.length === 0) return Number.NaN;
    let [sum, weight, plain] = [0, 0, 0];
    for (const [u, w] of near) [sum, weight, plain] = [sum + w * pos[u]!, weight + w, plain + pos[u]!];
    return weight > 0 ? sum / weight : plain / near.length;
  });
  const moved = layer.map((_, i) => i).filter((i) => !Number.isNaN(key[i])).sort((a, b) => key[a]! - key[b]! || a - b);
  let m = 0;
  const next = layer.map((v, i) => (Number.isNaN(key[i]) ? v : layer[moved[m++]!]!));
  next.forEach((v, i) => (pos[v] = i));
  return next;
}

/**
 * Each node's column by `align`, and an order inside each column that crosses few links: a link across several columns
 * holds a place in each column between, and sweeps from left to right and back sort each column by its neighbours
 * (Sugiyama barycenters), keeping the order with the least value-weighted crossings. Returns the cycle instead when the
 * links have one.
 */
export function sankeyOrder(l: SankeyLinks, align: SankeyAlign): SankeyOrder | { readonly cycle: readonly number[] } {
  const n = l.nodes;
  const { outs, ins } = adjacency(l);
  const sorted = topology(l, outs, ins);
  if ('cycle' in sorted) return sorted;
  const depth = new Int32Array(n);
  const height = new Int32Array(n);
  for (const v of sorted.order) for (const e of outs[v]!) depth[l.target[e]!] = Math.max(depth[l.target[e]!]!, depth[v]! + 1);
  for (const v of sorted.order.reverse()) for (const e of outs[v]!) height[v] = Math.max(height[v]!, height[l.target[e]!]! + 1);
  const last = depth.reduce((a, b) => Math.max(a, b), 0);
  const column = Int32Array.from(depth, (d, v) => {
    if (align === 'right') return last - height[v]!;
    if (align === 'justify') return outs[v]!.length === 0 && ins[v]!.length > 0 ? last : d;
    if (align === 'center' && ins[v]!.length === 0) return outs[v]!.length === 0 ? 0 : Math.min(...outs[v]!.map((e) => depth[l.target[e]!]!)) - 1;
    return d;
  });
  const incoming = new Float64Array(n);
  const outgoing = new Float64Array(n);
  l.value.forEach((w, e) => {
    outgoing[l.source[e]!]! += w;
    incoming[l.target[e]!]! += w;
  });

  const layers: number[][] = Array.from({ length: last + 1 }, () => []);
  column.forEach((c, v) => layers[c]!.push(v));
  const up: [number, number][][] = Array.from({ length: n }, () => []);
  const down: [number, number][][] = Array.from({ length: n }, () => []);
  const join = (u: number, v: number, w: number): void => void (down[u]!.push([v, w]), up[v]!.push([u, w]));
  const columnOf = Array.from(column);
  const routes = l.source.map((s, e) => {
    const route = [s];
    for (let c = column[s]! + 1; c < column[l.target[e]!]!; c++) {
      const between = up.length;
      up.push([]);
      down.push([]);
      layers[c]!.push(between);
      columnOf.push(c);
      route.push(between);
    }
    route.push(l.target[e]!);
    for (let i = 1; i < route.length; i++) join(route[i - 1]!, route[i]!, l.value[e]!);
    return route;
  });
  const pos = new Int32Array(up.length);
  for (const layer of layers) layer.forEach((v, i) => (pos[v] = i));
  const count = (): number => layers.reduce((sum, layer, c) => sum + (c < last ? crossings(layer, down, pos, layers[c + 1]!.length) : 0), 0);
  let best = layers.map((layer) => layer.slice());
  let least = count();
  // As in the graph package's layered layout: at most 24 sweeps, ending after 4 that find no fewer crossings.
  for (let k = 0, stale = 0; k < 24 && stale < 4 && least > 0; k++) {
    if (k % 2 === 0) for (let c = 1; c <= last; c++) layers[c] = sweep(layers[c]!, up, pos);
    else for (let c = last - 1; c >= 0; c--) layers[c] = sweep(layers[c]!, down, pos);
    const now = count();
    if (now < least) [least, best, stale] = [now, layers.map((layer) => layer.slice()), 0];
    else stale++;
  }
  return { columns: best, column: Int32Array.from(columnOf), routes, incoming, outgoing };
}

/**
 * The vertices and links of `o` in `box`. Columns spread evenly across the width; a node's height is the larger of its
 * totals in and out times one scale, the largest that fits the fullest column with `nodeGap` between vertices (a
 * smaller gap when the gaps would take over half the height). At each vertex, links leave in the order of the heights of
 * the vertices they go to and arrive in that of the ones they come from. Each column starts stacked with its spare
 * height shared out. Then each of `iterations` rounds stacks the links again and moves every vertex, column by column
 * from the right and back from the left, to where its links' ends line up best with their other ends (the
 * value-weighted mean, which lowers the value-weighted squared slope of its links), each move damped by 0.99 more than
 * the last and kept in column order without overlap.
 */
export function sankeyPlace(o: SankeyOrder, l: SankeyLinks, box: Box, nodeWidth: number, nodeGap: number, iterations: number): SankeyPlaced {
  const count = o.column.length;
  const last = o.columns.length - 1;
  // Each stretch of a link between two neighbouring columns, and the stretches out of and into each vertex.
  const from: number[] = [];
  const to: number[] = [];
  const link: number[] = [];
  const outs: number[][] = Array.from({ length: count }, () => []);
  const ins: number[][] = Array.from({ length: count }, () => []);
  o.routes.forEach((route, e) => {
    for (let i = 1; i < route.length; i++) {
      outs[route[i - 1]!]!.push(from.length);
      ins[route[i]!]!.push(from.length);
      from.push(route[i - 1]!);
      to.push(route[i]!);
      link.push(e);
    }
  });
  const size = (v: number): number => (v < l.nodes ? Math.max(o.incoming[v]!, o.outgoing[v]!) : l.value[link[ins[v]![0]!]!]!);
  const width = Math.min(nodeWidth, box.width);
  const step = last > 0 ? (box.width - width) / last : 0;
  const most = o.columns.reduce((a, c) => Math.max(a, c.length), 1);
  const gap = most > 1 ? Math.min(nodeGap, box.height / 2 / (most - 1)) : 0;
  let scale = Infinity;
  for (const c of o.columns) {
    const sum = c.reduce((a, v) => a + size(v), 0);
    if (sum > 0) scale = Math.min(scale, (box.height - (c.length - 1) * gap) / sum);
  }
  if (!(scale < Infinity)) scale = 0;
  const x = Float64Array.from(o.column, (c) => box.x + c * step);
  const height = Float64Array.from({ length: count }, (_, v) => size(v) * scale);
  const thickness = Float64Array.from(link, (e) => l.value[e]! * scale);
  const y = new Float64Array(count);
  // Each stretch's top at its two ends, below the top of its vertex there.
  const fromTop = new Float64Array(link.length);
  const toTop = new Float64Array(link.length);
  const stack = (): void => {
    for (const [lists, ends, tops] of [[outs, to, fromTop], [ins, from, toTop]] as const) {
      lists.forEach((list) => {
        let at = 0;
        for (const k of [...list].sort((a, b) => y[ends[a]!]! - y[ends[b]!]! || a - b)) [tops[k], at] = [at, at + thickness[k]!];
      });
    }
  };
  const fit = (c: readonly number[]): void => {
    let top = box.y;
    for (const v of c) [y[v], top] = [Math.max(y[v]!, top), Math.max(y[v]!, top) + height[v]! + gap];
    let bottom = box.y + box.height;
    for (let i = c.length - 1; i >= 0; i--) {
      const v = c[i]!;
      y[v] = Math.min(y[v]!, bottom - height[v]!);
      bottom = y[v]! - gap;
    }
  };
  const move = (v: number, alpha: number): void => {
    let [sum, weight] = [0, 0];
    for (const k of outs[v]!) [sum, weight] = [sum + l.value[link[k]!]! * (y[to[k]!]! + toTop[k]! - fromTop[k]!), weight + l.value[link[k]!]!];
    for (const k of ins[v]!) [sum, weight] = [sum + l.value[link[k]!]! * (y[from[k]!]! + fromTop[k]! - toTop[k]!), weight + l.value[link[k]!]!];
    if (weight > 0) y[v]! += (sum / weight - y[v]!) * alpha;
  };
  for (const c of o.columns) {
    let at = box.y;
    for (const v of c) [y[v], at] = [at, at + height[v]! + gap];
    const spare = (box.y + box.height - (at - gap)) / (c.length + 1);
    c.forEach((v, i) => (y[v]! += spare * (i + 1)));
  }
  for (let k = 0, alpha = 1; k < iterations; k++) {
    alpha *= 0.99;
    stack();
    for (let c = last; c >= 0; c--) {
      for (const v of o.columns[c]!) move(v, alpha);
      fit(o.columns[c]!);
    }
    for (let c = 0; c <= last; c++) {
      for (const v of o.columns[c]!) move(v, alpha);
      fit(o.columns[c]!);
    }
  }
  stack();
  const sy = new Float64Array(l.value.length);
  const ty = new Float64Array(l.value.length);
  link.forEach((e, k) => {
    if (from[k] === l.source[e]) sy[e] = y[from[k]!]! + fromTop[k]!;
    if (to[k] === l.target[e]) ty[e] = y[to[k]!]! + toTop[k]!;
  });
  return { width, x, y, height, thickness: Float64Array.from(l.value, (w) => w * scale), sy, ty };
}
