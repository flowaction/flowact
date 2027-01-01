import type { FieldOf, Id, RecordField, Relation, RelationField, RowSource, Store } from '@flowact/data';

/** A node point in zoom 1 CSS px: the box's top left, x in LTR direction, y down. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** A record's position: one accessor of the whole point, or one key per axis. */
export type PointField<R> =
  | RecordField<R, Point | undefined>
  | { readonly x: FieldOf<R, number | undefined>; readonly y: FieldOf<R, number | undefined> };

/** A record's size: one accessor of the whole size, or one key per side. */
export type SizeField<R> =
  | RecordField<R, Size | undefined>
  | { readonly width: FieldOf<R, number | undefined>; readonly height: FieldOf<R, number | undefined> };

export type EdgeId = string;

/** One edge: its two end node ids and an opaque `kind` the consumer names. */
export interface GraphEdge {
  readonly id: EdgeId;
  readonly source: Id;
  readonly target: Id;
  readonly kind?: string;
  /** The ids of the ports the edge starts and ends at, in a graph whose nodes have ports (`GraphOptions.ports`). */
  readonly sourcePort?: string;
  readonly targetPort?: string;
}

/** The ports of an edge's two ends. */
export type EdgePorts = Pick<GraphEdge, 'sourcePort' | 'targetPort'>;

/** A `Relation` that also names the ports of its edge's source and target node, as `listEdges` reads and writes it. */
export interface PortRelation extends Relation, EdgePorts {}

/** Why an accessor did not write: the store is left as it was. */
export type GraphRefusal =
  | { readonly kind: 'self' }
  | { readonly kind: 'duplicate' }
  | { readonly kind: 'cycle'; readonly path: readonly Id[] }
  | { readonly kind: 'read-only' };

/** null when the write went through as one store transaction. */
export type EdgeWrite = GraphRefusal | null;

/**
 * Reads and writes the edges of a graph. `read()` lists them in store order and includes edges whose other end is not a
 * node. Each write is one `origin: 'user'` transaction, undone by one `undo`; a refusal writes nothing; what
 * `store.transact` throws (a `beforeCommit` refusal) is thrown as is.
 */
export interface EdgeAccessor {
  read(): readonly GraphEdge[];
  subscribe(listener: () => void): () => void;
  readonly writable: boolean;
  /** `ports` is given only for an edge that starts or ends at one. */
  connect(source: Id, target: Id, kind?: string, ports?: EdgePorts): EdgeWrite;
  disconnect(id: EdgeId): EdgeWrite;
  setKind(id: EdgeId, kind: string | undefined): EdgeWrite;
  /**
   * Gives the edge another node at one end, or another port, and keeps its other values, as one transaction. Only an
   * accessor an app writes itself needs it, for a graph with `reconnect`: the graph does this for the ones made here.
   */
  reconnect?(id: EdgeId, end: 'source' | 'target', node: Id, port?: string): EdgeWrite;
}

export interface GraphFields<R> {
  /** The `getId` the store was made with. */
  readonly id: (record: R) => Id;
  readonly edges?: EdgeAccessor;
  readonly kind?: FieldOf<R, string | undefined> | RecordField<R, string | undefined>;
  readonly parent?: FieldOf<R, Id | undefined> | RecordField<R, Id | undefined>;
  readonly position?: PointField<R>;
  readonly size?: SizeField<R>;
}

export interface ListEdgeOptions {
  /** `in` (default): the record holding the list is the target. `out`: it is the source. */
  readonly points?: 'in' | 'out';
  /** Refuse a `connect` that closes a cycle. */
  readonly acyclic?: boolean;
}

export interface EdgeStoreFields<E> {
  readonly id: (edge: E) => Id;
  readonly source: FieldOf<E, Id | undefined> | RecordField<E, Id | undefined>;
  readonly target: FieldOf<E, Id | undefined> | RecordField<E, Id | undefined>;
  readonly kind?: FieldOf<E, string | undefined> | RecordField<E, string | undefined>;
  readonly sourcePort?: FieldOf<E, string | undefined> | RecordField<E, string | undefined>;
  readonly targetPort?: FieldOf<E, string | undefined> | RecordField<E, string | undefined>;
  /**
   * The record `connect` adds. Without it the accessor is not writable. When a graph with `clipboard` copies an edge,
   * `copied` is the record of that edge, so its other values can come along.
   */
  readonly create?: (edge: { readonly source: Id; readonly target: Id; readonly kind?: string } & EdgePorts, copied?: E) => E;
}

export interface GraphRead {
  /** Node ids in source order. */
  readonly nodes: readonly Id[];
  /** Edges whose two ends are nodes. */
  readonly edges: readonly GraphEdge[];
  /** Edges with an end that is not a node. */
  readonly outside: readonly GraphEdge[];
  /** Child to parent, both nodes, with the nodes on a parent cycle as roots. */
  readonly parent: ReadonlyMap<Id, Id>;
}

type Field<R, V> = FieldOf<R, V | undefined> | RecordField<R, V | undefined>;

/** A field's value: a key's, or an accessor's `read`. */
export function readField<R, V>(r: R, field: Field<R, V>): V | undefined {
  return typeof field === 'object' ? field.read(r) : (r[field as keyof R] as V | undefined);
}

/** A copy of `r` with the field set, or a key taken off for undefined. */
export function writeField<R, V>(r: R, field: Field<R, V>, value: V | undefined): R {
  if (typeof field === 'object') return field.write(r, value);
  const next = { ...r } as Record<keyof R, unknown>;
  if (value === undefined) delete next[field as keyof R];
  else next[field as keyof R] = value;
  return next as R;
}

const finite = (...v: readonly unknown[]): boolean => v.every((n) => typeof n === 'number' && Number.isFinite(n));

/** The record's point, or undefined unless both values are finite numbers. */
export function pointOf<R>(record: R, field: PointField<R>): Point | undefined {
  const p = 'read' in field ? field.read(record) : { x: record[field.x], y: record[field.y] };
  return p !== undefined && finite(p.x, p.y) ? { x: p.x as number, y: p.y as number } : undefined;
}

/** A copy of `record` with its position field set to `p`, every other field as it was. */
export function withPoint<R>(record: R, field: PointField<R>, p: Point): R {
  if ('read' in field) return field.write(record, p);
  return writeField<R, number>(writeField<R, number>(record, field.x, p.x), field.y, p.y);
}

/** The record's size, or undefined unless both values are finite numbers of 0 or more. */
export function sizeOf<R>(record: R, field: SizeField<R>): Size | undefined {
  const s = 'read' in field ? field.read(record) : { width: record[field.width], height: record[field.height] };
  return s !== undefined && finite(s.width, s.height) && (s.width as number) >= 0 && (s.height as number) >= 0 ? { width: s.width as number, height: s.height as number } : undefined;
}

/** A copy of `record` with its size field set to `s`, every other field as it was. */
export function withSize<R>(record: R, field: SizeField<R>, s: Size): R {
  if ('read' in field) return field.write(record, s);
  return writeField<R, number>(writeField<R, number>(record, field.width, s.width), field.height, s.height);
}

/** A path `from` ... `to` along the edges, or null. Adding the edge `to -> from` would close it into a cycle. */
function findPath(edges: readonly GraphEdge[], from: Id, to: Id): Id[] | null {
  const next = new Map<Id, Id[]>();
  for (const e of edges) next.set(e.source, [...(next.get(e.source) ?? []), e.target]);
  const back = new Map<Id, Id | null>([[from, null]]);
  const queue = [from];
  for (let k = 0; k < queue.length; k++) {
    const id = queue[k]!;
    if (id === to) {
      const path: Id[] = [];
      for (let at: Id | null = id; at !== null; at = back.get(at)!) path.push(at);
      return path.reverse();
    }
    for (const n of next.get(id) ?? []) {
      if (back.has(n)) continue;
      back.set(n, id);
      queue.push(n);
    }
  }
  return null;
}

const READ_ONLY: GraphRefusal = { kind: 'read-only' };

/** The ports of `e` that are set, and nothing else. */
export const portsOf = ({ sourcePort, targetPort }: EdgePorts = {}): EdgePorts => ({ ...(sourcePort !== undefined && { sourcePort }), ...(targetPort !== undefined && { targetPort }) });

const duplicate = (edges: readonly GraphEdge[], source: Id, target: Id, kind: string | undefined, ports: EdgePorts = {}, except?: EdgeId): boolean =>
  edges.some((e) => e.id !== except && e.source === source && e.target === target && e.kind === kind && e.sourcePort === ports.sourcePort && e.targetPort === ports.targetPort);

/** The refusal of a new edge `source -> target` of `kind` among `edges`, or null. */
export function refusal(edges: readonly GraphEdge[], source: Id, target: Id, kind: string | undefined, ports: EdgePorts | undefined, acyclic: boolean): GraphRefusal | null {
  if (source === target) return { kind: 'self' };
  if (duplicate(edges, source, target, kind, ports)) return { kind: 'duplicate' };
  const path = acyclic ? findPath(edges, target, source) : null;
  return path ? { kind: 'cycle', path } : null;
}

/** `read()` cached per store version, with where each edge id lives. */
function cached<R, At>(store: Store<R>, build: () => { edges: GraphEdge[]; at: Map<EdgeId, At> }) {
  let version = -1;
  let last = { edges: [] as GraphEdge[], at: new Map<EdgeId, At>() };
  return () => {
    if (store.version !== version) {
      last = build();
      version = store.version;
    }
    return last;
  };
}

/** The location of edge `id`; an id `read()` does not list is a RangeError. */
function locate<At>(at: ReadonlyMap<EdgeId, At>, id: EdgeId): At {
  const where = at.get(id);
  if (where === undefined) throw new RangeError(`no edge ${id}`);
  return where;
}

/**
 * `plain`, unless an earlier edge in store order has it (ids `1` and `'1'`), then `plain` and `#1`, `#2`, ... up to the
 * first not `taken`.
 */
function unique(taken: { has(id: EdgeId): boolean }, plain: EdgeId): EdgeId {
  let id = plain;
  for (let n = 1; taken.has(id); n++) id = `${plain}#${n}`;
  return id;
}

/**
 * The id of entry `index` in the list of `owner`: `${String(owner)}:${index}`, the Gantt link id, made `unique`. An id
 * ending in `#n` never ends in `:index`, so it cannot meet a later entry's plain id.
 */
export function listEdgeId(taken: { has(id: EdgeId): boolean }, owner: Id, index: number): EdgeId {
  return unique(taken, `${String(owner)}:${index}`);
}

/** Where the edges of an accessor are stored, for the parts of the view that write many at once, in one transaction. */
export interface EdgeHome {
  readonly store: Store<unknown>;
  /** The record each edge is in, and for a list its place there. */
  readonly at: () => ReadonlyMap<EdgeId, { readonly owner: Id; readonly index: number }>;
  /** The list of a record, for edges held in lists. */
  readonly list?: { read(record: unknown): readonly Relation[]; write(record: unknown, list: readonly Relation[]): unknown };
  /** Each list is on the source of its edges (`points: 'out'`). */
  readonly out?: boolean;
  /** The fields of an edge that is a record of its own. */
  readonly fields?: EdgeStoreFields<unknown>;
  readonly acyclic: boolean;
}
/** The home of each accessor made here. `src/index.ts` does not export it: an accessor an app writes has none. */
export const edgeHomes = new WeakMap<EdgeAccessor, EdgeHome>();

/**
 * Edges held as `Relation` lists inside node records, or `PortRelation` ones. An entry is one edge: with `points: 'in'` the record holding the
 * list is the target and the entry's `source` the source; with `'out'` the reverse. The edge id is `listEdgeId`'s.
 * `disconnect` and `setKind` find the entry through the current `read()`, so an id is never parsed back into an owner.
 */
export function listEdges<R>(store: Store<R>, id: (record: R) => Id, field: FieldOf<R, readonly Relation[] | undefined> | RelationField<R>, options: ListEdgeOptions = {}): EdgeAccessor {
  const out = options.points === 'out';
  const list = (r: R): readonly Relation[] => readField<R, readonly Relation[]>(r, field) ?? [];
  const current = cached(store, () => {
    const edges: GraphEdge[] = [];
    const at = new Map<EdgeId, { owner: Id; index: number }>();
    for (const key of store.ids()) {
      const owner = id(store.get(key)!);
      list(store.get(key)!).forEach((rel, index) => {
        const eid = listEdgeId(at, owner, index);
        const ends = out ? { source: owner, target: rel.source } : { source: rel.source, target: owner };
        edges.push({ id: eid, ...ends, ...(rel.kind !== undefined && { kind: rel.kind }), ...portsOf(rel as PortRelation) });
        at.set(eid, { owner: key, index });
      });
    }
    return { edges, at };
  });
  const writeList = (owner: Id, next: (rels: readonly Relation[]) => readonly Relation[]): null => {
    store.transact((d) => d.update(owner, (r) => writeField<R, readonly Relation[]>(r, field, next(list(r)))), { origin: 'user' });
    return null;
  };
  const accessor: EdgeAccessor = {
    read: () => current().edges,
    subscribe: (listener) => store.subscribe(listener),
    writable: true,
    connect(source, target, kind, ports) {
      const no = refusal(current().edges, source, target, kind, ports, options.acyclic === true);
      if (no) return no;
      const rel: PortRelation = { source: out ? target : source, ...(kind === undefined ? {} : { kind }), ...portsOf(ports) };
      return writeList(out ? source : target, (rels) => [...rels, rel]);
    },
    disconnect(eid) {
      const { owner, index } = locate(current().at, eid);
      return writeList(owner, (rels) => rels.filter((_, i) => i !== index));
    },
    setKind(eid, kind) {
      const { edges, at } = current();
      const { owner, index } = locate(at, eid);
      const edge = edges.find((e) => e.id === eid)!;
      if (edge.kind === kind) return null;
      if (duplicate(edges, edge.source, edge.target, kind, edge, eid)) return { kind: 'duplicate' };
      return writeList(owner, (rels) =>
        rels.map((rel, i) => {
          if (i !== index) return rel;
          const { kind: _, ...rest } = rel;
          return kind === undefined ? rest : { ...rest, kind };
        }),
      );
    },
  };
  edgeHomes.set(accessor, { store, at: () => current().at, acyclic: options.acyclic === true, out, list: { read: list, write: (r: R, l: readonly Relation[]) => writeField(r, field, l) } } as unknown as EdgeHome);
  return accessor;
}

/** The record each `storeEdges` edge was read from, so the view's edge editor sees a change to its other values. */
export const edgeRecords = new WeakMap<GraphEdge, unknown>();

/**
 * Edges held as records of their own store, one record per edge; a record without a source or a target is not read.
 * The edge id is `String(fields.id(edge))` made `unique`. Writable only with `create`; `setKind` also needs
 * `fields.kind`.
 */
export function storeEdges<E>(store: Store<E>, fields: EdgeStoreFields<E>, options: { readonly acyclic?: boolean } = {}): EdgeAccessor {
  const current = cached(store, () => {
    const edges: GraphEdge[] = [];
    const at = new Map<EdgeId, { owner: Id; index: number }>();
    for (const key of store.ids()) {
      const e = store.get(key)!;
      const source = readField<E, Id>(e, fields.source);
      const target = readField<E, Id>(e, fields.target);
      if (source === undefined || target === undefined) continue;
      const kind = fields.kind === undefined ? undefined : readField<E, string>(e, fields.kind);
      const eid = unique(at, String(fields.id(e)));
      const edge = {
        id: eid,
        source,
        target,
        ...(kind !== undefined && { kind }),
        ...portsOf({ sourcePort: fields.sourcePort && readField<E, string>(e, fields.sourcePort), targetPort: fields.targetPort && readField<E, string>(e, fields.targetPort) } as EdgePorts),
      };
      edgeRecords.set(edge, e);
      edges.push(edge);
      at.set(eid, { owner: key, index: 0 });
    }
    return { edges, at };
  });
  const { create, kind: kindField } = fields;
  const write = (fn: Parameters<Store<E>['transact']>[0]): null => {
    store.transact(fn, { origin: 'user' });
    return null;
  };
  const accessor: EdgeAccessor = {
    read: () => current().edges,
    subscribe: (listener) => store.subscribe(listener),
    writable: create !== undefined,
    connect(source, target, kind, ports) {
      if (create === undefined) return READ_ONLY;
      const no = refusal(current().edges, source, target, kind, ports, options.acyclic === true);
      if (no) return no;
      return write((d) => d.add(create({ source, target, ...(kind !== undefined && { kind }), ...portsOf(ports) })));
    },
    disconnect(eid) {
      if (create === undefined) return READ_ONLY;
      const { owner } = locate(current().at, eid);
      return write((d) => d.remove(owner));
    },
    setKind(eid, kind) {
      if (create === undefined || kindField === undefined) return READ_ONLY;
      const { edges, at } = current();
      const { owner } = locate(at, eid);
      const edge = edges.find((e) => e.id === eid)!;
      if (edge.kind === kind) return null;
      if (duplicate(edges, edge.source, edge.target, kind, edge, eid)) return { kind: 'duplicate' };
      return write((d) => d.update(owner, (r) => writeField<E, string>(r, kindField, kind)));
    },
  };
  edgeHomes.set(accessor, { store, at: () => current().at, acyclic: options.acyclic === true, fields } as unknown as EdgeHome);
  return accessor;
}

/**
 * The nodes of `source` in its order, its edges split by whether both ends are nodes, and the parent hierarchy: a
 * parent that is not a node, or a parent cycle, leaves the node a root.
 */
export function readGraph<R>(source: RowSource<R>, fields: GraphFields<R>): GraphRead {
  const nodes = source.ids();
  const isNode = new Set(nodes);
  const edges: GraphEdge[] = [];
  const outside: GraphEdge[] = [];
  for (const e of fields.edges?.read() ?? []) (isNode.has(e.source) && isNode.has(e.target) ? edges : outside).push(e);
  const parent = new Map<Id, Id>();
  const field = fields.parent;
  if (field !== undefined) {
    const up = new Map<Id, Id>();
    for (const id of nodes) {
      const p = readField<R, Id>(source.get(id)!, field);
      if (p !== undefined && isNode.has(p)) up.set(id, p);
    }
    // Each node is walked once: a walk stops at a node already settled, and a node met twice in one walk closes a cycle.
    const settled = new Set<Id>();
    for (const start of nodes) {
      const path: Id[] = [];
      const onPath = new Map<Id, number>();
      let at: Id | undefined = start;
      while (at !== undefined && !settled.has(at) && !onPath.has(at)) {
        onPath.set(at, path.push(at) - 1);
        at = up.get(at);
      }
      const cycleFrom = at !== undefined && onPath.has(at) ? onPath.get(at)! : path.length;
      path.forEach((id, i) => {
        settled.add(id);
        const p = up.get(id);
        if (i < cycleFrom && p !== undefined) parent.set(id, p);
      });
    }
  }
  return { nodes, edges, outside, parent };
}
