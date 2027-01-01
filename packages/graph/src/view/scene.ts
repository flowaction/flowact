import type { Id, RowSource } from '@flowact/data';
import { indexIntervals, type IntervalIndex } from '@flowact/virtual';
import { pointOf, readGraph, sizeOf, type EdgeId, type GraphEdge, type GraphFields, type Point, type Size } from '../contract.ts';
import { containersOf, layered, selfLoop } from '../layered.ts';
import { apart, bundle, direct, straight, type EdgePath, type GraphLayout, type LayoutEdge, type LayoutGraph, type LayoutNode, type NodeBox, type NodePort } from '../layout.ts';
import type { GraphPorts } from './ports.ts';

/** What the view draws from: the layout, node and edge indexes for the drawn area, and each node's source index. */
export interface Scene {
  readonly layout: GraphLayout;
  /** Added to a layout point to get a canvas point, so a negative fixed point still lands inside the canvas. */
  readonly origin: Point;
  readonly edges: ReadonlyMap<EdgeId, GraphEdge>;
  /** The edges with an end that is not a node (`GraphRead.outside`), hidden ends moved to their group as `edges` are. */
  readonly outside: readonly GraphEdge[];
  readonly order: ReadonlyMap<Id, number>;
  readonly nodeIndex: IntervalIndex<Id>;
  readonly edgeIndex: IntervalIndex<EdgeId>;
  /** What `layered` or the `layout` option returned, the `previous` of the next scene; null when neither was called. */
  readonly laid: GraphLayout | null;
  /** Each drawn node with a child in the parent hierarchy, to the number of nodes its collapse hides (0 when expanded). */
  readonly groups: ReadonlyMap<Id, number>;
  /** Each node a collapse hides, to the outermost collapsed group it is in: the drawn node that stands for it. */
  readonly hidden: ReadonlyMap<Id, Id>;
  /** Each drawn edge that stands for more than one stored edge (parallel edges a collapse merged), to how many. */
  readonly merged: ReadonlyMap<EdgeId, number>;
  /**
   * The edges of `edges` that are hierarchy lines the layout drew (`GraphLayout.parents`), not stored ones: id
   * `line:<child>`, no kind, read only, and drawn without an arrow head.
   */
  readonly lines: ReadonlySet<EdgeId>;
  /**
   * Each node drawn as a container (`GraphOptions.container`): whether it is a lane, and its CSS `z-index`, below 0 and
   * higher for an inner container, so a container sits under the edges and each takes the presses on its own empty area.
   */
  readonly containers: ReadonlyMap<Id, { readonly lane: boolean; readonly z: number }>;
  /** The ports of each drawn node that has some. */
  readonly ports: ReadonlyMap<Id, readonly NodePort[]>;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Boxes and edge paths. A node with a position value is drawn there. When every node has
 * one, `layered` is not called and edges are `direct`'s right-angled paths between node borders (a self loop is
 * `layered`'s loop). Otherwise `layered` places the others; an edge with a positioned end is the same `direct` path as
 * in the all-positioned case, not the path `layered` returns for it. `previous` (the last scene's
 * `laid`) keeps the parts an edit did not touch where they were; with position values `layered` keeps them only
 * while no placed node overlaps a positioned one.
 *
 * A node inside a `collapsed` group is not drawn: its edges go to the outermost collapsed group it is in, an edge inside
 * one group is dropped, and a rerouted edge whose ends another edge already joins is dropped, so a collapsed group is
 * one box whose edges meet its border once per other end.
 *
 * With `container`, the parent hierarchy of the nodes `layered` places goes into the layout input and `layered` draws
 * the nodes `container` names as containers; a collapsed group has no drawn child, so it is a
 * plain box.
 *
 * With `layout`, it is called in place of `layered`, also when every node has a position value, and gets the parent
 * hierarchy of the drawn nodes. Its path for an edge is drawn when it gave both ends the boxes they are drawn in, so
 * also for positioned ends it placed there.
 *
 * `look` gives each edge's `LayoutEdge.look` in the layout input, so ends drawn alike may share a point and others do
 * not; the `direct` paths are moved apart the same way (`apart`).
 *
 * A layout that draws the parent hierarchy (`tree`, and `orthogonal` over one) hands back a line per child
 * (`GraphLayout.parents`). Each becomes a read-only edge of the scene (`lines`), so a graph whose records give only a
 * parent is drawn with its lines, and they are in the table, the descriptions and the keyboard walk as any edge is.
 * A pair a stored edge already joins, either way round, keeps that edge alone and no line.
 *
 * With `ports` the nodes' ports go into the layout input, and an edge that names one starts or ends there whatever drew
 * it (`routePorts`). An expanded container has none, and an edge moved to a collapsed group leaves from its border.
 */
export function sceneOf<R>(source: RowSource<R>, fields: GraphFields<R>, size: Size | ((id: Id) => Size), previous?: GraphLayout | null, collapsed: ReadonlySet<Id> = new Set(), container?: (id: Id) => 'group' | 'lane' | undefined, layout?: (graph: LayoutGraph, previous: GraphLayout | null) => GraphLayout, look?: (edge: GraphEdge) => string | undefined, ports?: GraphPorts<R>): Scene {
  const read = readGraph(source, fields);
  const hidden = collapsed.size ? hiddenIn(read.parent, collapsed, read.nodes) : new Map<Id, Id>();
  const groups = new Map<Id, number>();
  for (const [, p] of read.parent) if (!hidden.has(p)) groups.set(p, 0);
  for (const [, g] of hidden) groups.set(g, groups.get(g)! + 1);
  const merged = new Map<EdgeId, number>();
  const all = hidden.size ? rerouted(read.edges, hidden, merged) : read.edges;
  const shown: readonly (GraphEdge & LayoutEdge)[] = look ? all.map((e) => { const l = look(e); return l === undefined ? e : { ...e, look: l }; }) : all;
  const nodes = new Map<Id, NodeBox>();
  const order = new Map<Id, number>();
  const input: LayoutNode[] = [];
  const doors = new Map<Id, readonly NodePort[]>();
  read.nodes.forEach((id, i) => {
    if (hidden.has(id)) return;
    order.set(id, i);
    const r = source.get(id)!;
    const s = (fields.size && sizeOf(r, fields.size)) ?? (typeof size === 'function' ? size(id) : size);
    const p = fields.position && pointOf(r, fields.position);
    const up = (container || layout) && read.parent.get(id);
    if (p) nodes.set(id, { x: p.x, y: p.y, width: s.width, height: s.height });
    const own = ports?.of(r);
    if (own?.length) doors.set(id, own);
    input.push({ id, width: s.width, height: s.height, ...(p && { fixed: p }), ...(up !== undefined && { parent: up }), ...(own?.length && { ports: own }) });
  });
  const graph = { nodes: input, edges: shown };
  const laid = layout ? layout(graph, previous ?? null) : nodes.size < input.length ? layered(graph, { ...(previous && { previous }), ...(container && { container }) }) : null;
  const boxes = laid && container ? containersOf({ nodes: input, edges: [] }, container) : new Map<Id, { lane: boolean; depth: number }>();
  let deepest = 0;
  for (const b of boxes.values()) deepest = Math.max(deepest, b.depth);
  const containers = new Map([...boxes].map(([id, b]) => [id, { lane: b.lane, z: b.depth - deepest - 1 }]));
  if (laid) {
    for (const n of input) {
      const b = laid.nodes.get(n.id);
      if (!b) throw new RangeError(`layout: no box for node ${String(n.id)}`);
      if (!n.fixed) nodes.set(n.id, b);
    }
  }
  const paths = new Map<EdgeId, EdgePath>();
  const edges = new Map<EdgeId, GraphEdge>();
  const own: (GraphEdge & LayoutEdge)[] = [];
  for (const e of shown) {
    const a = nodes.get(e.source)!;
    const b = nodes.get(e.target)!;
    const fits = (box: NodeBox, id: Id) => (layout ? same : (p: NodeBox, q: NodeBox | undefined) => p === q)(box, laid!.nodes.get(id));
    const path = laid && fits(a, e.source) && fits(b, e.target) ? laid.edges.get(e.id) : undefined;
    if (path) paths.set(e.id, path);
    else own.push(e);
    edges.set(e.id, e);
  }
  // Limit: past DIRECT edges the paths know only their two boxes, to keep the first render of 100,000 placed nodes in
  // budget; route only the drawn area if such a graph needs clear lines.
  if (own.length > DIRECT) for (const e of own) paths.set(e.id, segment(nodes.get(e.source)!, nodes.get(e.target)!, e.source === e.target));
  else if (own.length) for (const [id, p] of direct(nodes, own, (b) => segment(b, b, true))) paths.set(id, p);
  if (own.length > DIRECT || (own.length && own.length < shown.length)) apart(nodes, shown, paths);
  // `layered` drew the other edges without these. A caller's `layout` keeps the paths it gave.
  // Limit: with containers the two sets of lines may share a track; moving them again crowds lines at the headers.
  if (!layout && !containers.size && own.length <= DIRECT && own.length && own.length < shown.length) bundle(nodes, shown, paths);
  // The hierarchy lines the layout drew, where no stored edge already joins the pair either way round.
  const lines = new Set<EdgeId>();
  if (laid?.parents.size) {
    const pair = (s: Id, t: Id): string => JSON.stringify([s, t]);
    const joined = new Set(shown.flatMap((e) => [pair(e.source, e.target), pair(e.target, e.source)]));
    for (const [child, path] of laid.parents) {
      const up = read.parent.get(child);
      const id = `line:${String(child)}`;
      if (up === undefined || !nodes.has(up) || !nodes.has(child) || joined.has(pair(up, child)) || edges.has(id)) continue;
      edges.set(id, { id, source: up, target: child });
      paths.set(id, path);
      lines.add(id);
    }
  }
  if (doors.size) {
    for (const id of containers.keys()) doors.delete(id);
    ports!.route(nodes, (id) => doors.get(id), shown, paths, [...nodes].filter(([id]) => !containers.has(id)).map(([, b]) => b), !layout && !containers.size);
  }
  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  for (const b of nodes.values()) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  // A line around a node from its port may run past every box, and its stroke needs a little room too.
  if (doors.size) for (const p of paths.values()) for (const q of p.points) {
    minX = Math.min(minX, q.x - 2);
    minY = Math.min(minY, q.y - 2);
    maxX = Math.max(maxX, q.x + 2);
    maxY = Math.max(maxY, q.y + 2);
  }
  const drawn: GraphLayout = { nodes, edges: paths, parents: new Map(), width: maxX - minX, height: maxY - minY };
  return {
    layout: drawn,
    origin: { x: 0 - minX, y: 0 - minY },
    edges,
    outside: hidden.size ? rerouted(read.outside, hidden, merged) : read.outside,
    merged,
    lines,
    containers,
    ports: doors,
    order,
    laid,
    groups,
    hidden,
    nodeIndex: indexIntervals([...nodes].map(([id, b]) => ({ id, lo: b.x, hi: b.x + b.width }))),
    edgeIndex: indexIntervals(
      [...paths].map(([id, p]) => {
        const xs = p.points.map((q) => q.x);
        return { id, lo: Math.min(...xs), hi: Math.max(...xs) };
      }),
    ),
  };
}

/** Each node inside a collapsed group, to the outermost collapsed group it is in. `parent` has no cycle (`readGraph`). */
function hiddenIn(parent: ReadonlyMap<Id, Id>, collapsed: ReadonlySet<Id>, nodes: readonly Id[]): Map<Id, Id> {
  // The outermost collapsed node among a node and its ancestors, or null; each node is settled once.
  const within = new Map<Id, Id | null>();
  for (const start of nodes) {
    const path: Id[] = [];
    for (let at: Id | undefined = start; at !== undefined && !within.has(at); at = parent.get(at)) path.push(at);
    for (let i = path.length - 1; i >= 0; i--) {
      const id = path[i]!;
      const p = parent.get(id);
      within.set(id, (p === undefined ? null : within.get(p)!) ?? (collapsed.has(id) ? id : null));
    }
  }
  const hidden = new Map<Id, Id>();
  for (const [id, p] of parent) {
    const g = within.get(p)!;
    if (g !== null) hidden.set(id, g);
  }
  return hidden;
}

/**
 * `edges` with each hidden end moved to its group, less those inside one group and those parallel to another; `merged`
 * counts, for each edge kept, the stored edges it stands for when that is more than one.
 */
function rerouted(edges: readonly GraphEdge[], hidden: ReadonlyMap<Id, Id>, merged: Map<EdgeId, number>): GraphEdge[] {
  const ends = (s: Id, t: Id): string => JSON.stringify([s, t]);
  const joined = new Map(edges.filter((e) => !hidden.has(e.source) && !hidden.has(e.target)).map((e) => [ends(e.source, e.target), e.id]));
  const out: GraphEdge[] = [];
  for (const e of edges) {
    const source = hidden.get(e.source) ?? e.source;
    const target = hidden.get(e.target) ?? e.target;
    const by = joined.get(ends(source, target));
    if (source === e.source && target === e.target) out.push(e);
    else if (source === target) continue;
    else if (by !== undefined) merged.set(by, (merged.get(by) ?? 1) + 1);
    else {
      joined.set(ends(source, target), e.id);
      // The group does not have the port of the node inside it.
      const { sourcePort, targetPort, ...rest } = e;
      out.push({ ...rest, source, target, ...(source === e.source && sourcePort !== undefined && { sourcePort }), ...(target === e.target && targetPort !== undefined && { targetPort }) });
    }
  }
  return out;
}

/** The most edges between placed nodes that look for a way around other boxes (`direct`). */
const DIRECT = 20_000;

const same = (a: NodeBox, b: NodeBox | undefined): boolean => b !== undefined && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/** The path of an edge between boxes `a` and `b` that `layered` did not route: `layered`'s self loop, else `straight`'s. */
export const segment = (a: NodeBox, b: NodeBox, loop: boolean): EdgePath => (loop ? { points: selfLoop(a, false, 24), reversed: false } : straight(a, b));

const ys = (points: readonly Point[]): [number, number] => [Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.y))];

/** Nodes whose box meets `area` (layout coordinates), in source order. */
export function nodesIn(scene: Scene, area: Rect): Id[] {
  const { nodes } = scene.layout;
  return scene.nodeIndex
    .query({ start: area.x, end: area.x + area.width })
    .filter((id) => {
      const b = nodes.get(id)!;
      return b.y < area.y + area.height && b.y + b.height >= area.y;
    })
    .sort((a, b) => scene.order.get(a)! - scene.order.get(b)!);
}

/** Edges whose points' bounding box meets `area` (layout coordinates). */
export function edgesIn(scene: Scene, area: Rect): EdgeId[] {
  const { edges } = scene.layout;
  return scene.edgeIndex.query({ start: area.x, end: area.x + area.width }).filter((id) => {
    const [lo, hi] = ys(edges.get(id)!.points);
    return lo < area.y + area.height && hi >= area.y;
  });
}
