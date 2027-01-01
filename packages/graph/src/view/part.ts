/// <reference lib="dom" />
import type { Draft, Id, Store } from '@flowact/data';
import type { MovedEdge, MovedEnd } from './reconnect.ts';
import { edgeHomes, portsOf, readField, readGraph, writeField, type EdgeHome, type EdgeId, type GraphEdge, type Point, type Size } from '../contract.ts';
import { DEFAULT_EDIT_MESSAGES, type GraphEditMessages } from '../edit-messages.ts';
import type { GraphMessages } from '../messages.ts';
import type { GraphPressKind } from '../toolbar-messages.ts';
import type { GraphClipboard } from './clipboard.ts';
import type { GraphOptions } from './graph.ts';
import type { GraphRemoval } from './removal.ts';
import type { Rect, Scene } from './scene.ts';
import type { GraphSnap } from './snap.ts';

/** What the graph hands an editing part. Called by the graph, not by apps: it may gain and lose members in any release. */
export interface GraphPartContext<R> {
  readonly root: HTMLElement;
  readonly options: GraphOptions<R>;
  readonly messages: GraphMessages;
  scene(): Scene;
  /** The node whose element is or holds `el`. */
  idOf(el: Element): Id | undefined;
  nameOf(id: Id): string;
  /** What several nodes, or the one, are called in an announcement. */
  namesOf(ids: readonly Id[]): string;
  selected(): readonly Id[];
  /** Selects `ids` as a gesture does: reported, and drawn unless the app controls the selection. */
  select(ids: readonly Id[]): void;
  editable(id?: Id): boolean;
  sayLocked(id: Id): boolean;
  say(text: string): void;
  /** Runs a write, announces `ok`, or the refusal of `name` when it throws. Whether it went through. */
  write(run: () => void, name: string, ok: string): boolean;
  /** Whether a gesture, a drawn box or a dialog has the keys. */
  busy(): boolean;
  /** Draws what was just written now, with focus on node `id`, or on the graph without one. */
  settle(id: Id | undefined): void;
  /** Runs `write`, the stores' transactions in it being one undo step for `history`. */
  step(write: () => void): void;
  /** What has focus in the graph. */
  focused(): { readonly node: Id } | { readonly edge: EdgeId; readonly from: Id; readonly dir: 'out' | 'in' } | null;
  /** What an announcement calls edge `id`, as it is stored. */
  edgeName(id: EdgeId): string;
  /** Starts the gesture that chooses another node for an end of an edge: by keys from the node `to`, or without one by the pointer `pointer`. */
  moveEnd(at: { readonly from: Id; readonly to: Id | undefined; readonly fromPort: string | undefined; readonly toPort: string | undefined; readonly moved: MovedEnd }, pointer?: number): void;
  /** Gives focus to a drawn edge, as reached from the node `from`. */
  focusEdge(id: EdgeId, from: Id, dir: 'out' | 'in'): void;
  focusNode(id: Id): void;
  /** Whether the gesture `kind` can start at node `id`, and for a connect whether it could end anywhere. */
  canStart(kind: 'connect' | 'move' | 'parent', id: Id): boolean;
  /** Starts a gesture that the next press, or the keys, finish. */
  start(kind: 'connect' | 'move' | 'parent', id: Id): void;
  /** The running gesture and the node it is at. `tap`: it waits for a press. */
  gesture(): { readonly id: Id; readonly kind: GraphPressKind; readonly tap: boolean } | null;
  cancel(): void;
  /** Whether a press on a node adds it to the selection or drops it, as with Ctrl or Cmd; given `on`, sets it. */
  adding(on?: boolean): boolean;
  /** Whether node `id` can be moved. */
  movable(id: Id): boolean;
  /** What of the layout the scrollport shows. */
  view(): Rect;
  zoom(): number;
  /** The layout point under the client point `client`. */
  at(client: Point): Point;
  /** The size of a node without one of its own; of an `'auto'` side, an estimate. */
  nodeSize(): Size;
  /** The middle of the text drawn on edge `id`, and half its width, in layout coordinates. */
  label(id: EdgeId): (Point & { readonly half: number }) | undefined;
  /** Holds the drawn nodes, in layout coordinates from the scene's `origin` on. */
  readonly stage: HTMLElement;
  /** The side a start is at. */
  readonly side: 'left' | 'right';
  /** Asks in a dialog which of `choices` to do. Focus goes back to node `back`, or to the graph, or where a function puts it. `more` stands over the choices. */
  choose(title: string, choices: readonly (readonly [text: string, run: () => void])[], back: Id | undefined | (() => void), more?: HTMLElement): void;
  /** Deletes `ids`, with `removal`. */
  readonly remove: ((ids: readonly Id[]) => void) | undefined;
  readonly removal: ReturnType<GraphRemoval<R>> | undefined;
  readonly clipboard: ReturnType<GraphClipboard<R>> | undefined;
  readonly snap: ReturnType<GraphSnap<R>> | undefined;
}

/** What the graph keeps of an editing part. */
export interface GraphPart {
  /** Added to the keyboard help. */
  readonly help: string;
  /** A key no gesture, control or app handler took, on the element `at`. Whether it was one of the part's. */
  key(e: KeyboardEvent, at: Element): boolean;
  /** The focused edge was placed: `el` covers it, and `ends` are its two end points in `el`, zoom 1 CSS px. */
  edge?(el: HTMLElement, ends: readonly Point[]): void;
  /** A press no gesture took. Whether it was one of the part's. */
  press?(e: PointerEvent): boolean;
  /** The graph was drawn, or another node has focus. */
  place?(): void;
  destroy?(): void;
}

export const editMessages = (g: { readonly options: { readonly messages?: Partial<GraphEditMessages> } }): GraphEditMessages => ({ ...DEFAULT_EDIT_MESSAGES, ...g.options.messages });

/** The nodes an edit of what has focus takes: the focused node, with the rest of the selection when it is one of them, or the selection while the graph itself has focus. */
export function targets<R>(g: GraphPartContext<R>, at: Element): readonly Id[] {
  const picked = g.selected().filter((id) => g.scene().order.has(id));
  const id = g.idOf(at);
  return id === undefined ? (at === g.root ? picked : []) : picked.includes(id) ? picked : [id];
}

/** `ids` with the nodes a collapsed group or an expanded container among them holds, in store order. */
export function withInside<R>(g: GraphPartContext<R>, ids: readonly Id[]): ReadonlySet<Id> {
  const { store, fields } = g.options;
  const { hidden, containers, order } = g.scene();
  const { parent } = readGraph(store, fields);
  const all = new Set(ids);
  const held = (id: Id): boolean => {
    if (all.has(id)) return true;
    // A node a filter hides stays where it is, as in a move.
    if (!order.has(id) && !hidden.has(id)) return false;
    for (let up = parent.get(id); up !== undefined; up = parent.get(up)) if (all.has(up) && (containers.has(up) || hidden.get(id) === up)) return true;
    return false;
  };
  return new Set(store.ids().filter(held));
}

/** Where the edges of the graph are stored, when it may write them: lists in its own records, or a store of their own. */
export const edgeHome = <R>(g: GraphPartContext<R>): EdgeHome | undefined => {
  const edges = g.options.fields.edges;
  return edges?.writable ? edgeHomes.get(edges) : undefined;
};

/** Writes nodes and edges: one transaction when the nodes hold the edges, else one in each store, both or neither. */
export function writeBoth<R>(g: GraphPartContext<R>, nodes: (draft: Draft<R>) => void, edges: ((draft: Draft<unknown>) => void) | undefined): void {
  const { store } = g.options;
  const other = edgeHome(g)?.store;
  const shared = other === (store as Store<unknown>);
  g.step(() => {
    const tx = store.transact((d) => {
      nodes(d);
      if (shared) edges?.(d as unknown as Draft<unknown>);
    }, { origin: 'user' });
    if (shared || !edges || !other) return;
    try {
      other.transact(edges, { origin: 'user' });
    } catch (err) {
      const back = tx && store.undo();
      if (back) store.forget(back);
      throw err;
    }
  });
}

/** Gives edge `was` the ends of `next`, its other values kept. A list entry goes to the list of its new owner. */
export function moveEdge(home: EdgeHome, d: Draft<unknown>, was: GraphEdge, next: MovedEdge): void {
  const { owner, index } = home.at().get(was.id)!;
  const { list, fields, out } = home;
  if (!list) {
    return d.update(owner, (r) => {
      for (const key of ['source', 'target', 'sourcePort', 'targetPort'] as const) {
        const field = fields![key];
        if (field !== undefined && next[key] !== was[key]) r = writeField<unknown, unknown>(r, field as never, next[key]);
      }
      return r;
    });
  }
  const [to, source] = out ? [next.source, next.target] : [next.target, next.source];
  const { sourcePort: _, targetPort: __, ...entry } = list.read(d.get(owner))[index] as GraphEdge;
  const moved = { ...entry, source, ...portsOf(next) };
  if (to === owner) return d.update(owner, (r) => list.write(r, list.read(r).map((rel, i) => (i === index ? moved : rel))));
  d.update(owner, (r) => list.write(r, list.read(r).filter((___, i) => i !== index)));
  d.update(to, (r) => list.write(r, [...list.read(r), moved]));
}

/** Adds the edge `next`, as `connect` of its accessor does. */
export function addEdge({ list, fields, out }: EdgeHome, d: Draft<unknown>, next: MovedEdge): void {
  if (!list) return void d.add(fields!.create!(next));
  const { source, target, kind } = next;
  d.update(out ? source : target, (r) => list.write(r, [...list.read(r), { source: out ? target : source, ...(kind !== undefined && { kind }), ...portsOf(next) }]));
}

/** Takes the edges `ids` out of `home`. Lists of a node the same write removed went with it. */
export function dropEdges(home: EdgeHome, ids: readonly EdgeId[], draft: Draft<unknown>): void {
  const out = new Map<Id, Set<number>>();
  for (const id of ids) {
    const { owner, index } = home.at().get(id)!;
    if (!home.list) draft.remove(owner);
    else if (draft.get(owner) !== undefined) out.set(owner, (out.get(owner) ?? new Set()).add(index));
  }
  for (const [owner, gone] of out) draft.update(owner, (r) => home.list!.write(r, home.list!.read(r).filter((_, i) => !gone.has(i))));
}

/** Takes a copy of the edges between `nodes`: how many, and what adds them between the nodes `to` maps those to. */
export function copyEdges(home: EdgeHome, edges: readonly GraphEdge[], nodes: ReadonlySet<Id>): { readonly count: number; add(draft: Draft<unknown>, to: ReadonlyMap<Id, Id>): void } {
  const inner = edges.filter((e) => nodes.has(e.source) && nodes.has(e.target)).map((edge) => {
    const { owner, index } = home.at().get(edge.id)!;
    const record = home.store.get(owner);
    return { edge, owner, entry: home.list ? home.list.read(record)[index]! : record };
  });
  return {
    count: inner.length,
    add(draft, to) {
      const { list, fields } = home;
      if (!list) {
        for (const { edge: { id: _, ...e }, entry } of inner) draft.add(fields!.create!({ ...e, source: to.get(e.source)!, target: to.get(e.target)! }, entry));
        return;
      }
      // A copied record came with the list of the first one: what it joins to nodes that were not copied goes.
      for (const [from, id] of to) {
        const own = inner.filter((x) => x.owner === from).map(({ entry }) => entry as { readonly source: Id }).map((rel) => ({ ...rel, source: to.get(rel.source)! }));
        draft.update(id, (r) => (own.length || list.read(r).length ? list.write(r, own) : r));
      }
    },
  };
}

/** `record` with its parent changed to `to`. */
export const withParent = <R>(g: GraphPartContext<R>, record: R, to: (parent: Id) => Id | undefined): R => {
  const field = g.options.fields.parent;
  const was = field === undefined ? undefined : readField<R, Id>(record, field);
  const next = was === undefined ? was : to(was);
  return next === was ? record : writeField<R, Id>(record, field!, next);
};
