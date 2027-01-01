/// <reference lib="dom" />
import type { Id } from '@flowact/data';
import { portsOf, refusal, writeField, type EdgeAccessor, type EdgeHome, type EdgeId, type EdgeWrite, type GraphEdge } from '../contract.ts';
import { adoptStyle } from '../adopt-style.ts';
import { edgeHome, editMessages, type GraphPart, type GraphPartContext } from './part.ts';

/** What `GraphOptions.canConnect` is asked about: the two records, and the edge that would join them. */
export interface GraphConnectQuery<R> {
  readonly source: R;
  readonly target: R;
  readonly kind?: string;
  readonly sourcePort?: string;
  readonly targetPort?: string;
  /** The edge whose end is moved; none for a new one. */
  readonly edge?: EdgeId;
}

/** Moving one end of an edge (`GraphOptions.reconnect`). */
export type GraphReconnect<R> = (graph: GraphPartContext<R>) => GraphPart;

/** The edge a moved end would make. */
export type MovedEdge = Omit<GraphEdge, 'id'>;

/** An end of an edge on its way to another node. */
export interface MovedEnd {
  /** Asks `canConnect` about it. */
  readonly id: EdgeId;
  /** Said at the start, and again on the node the end is at. */
  readonly text: string;
  /** The edge with the end at a node and port. */
  at(node: Id, port: string | undefined): MovedEdge;
  /** Whether that is where the end was. */
  same(node: Id, port: string | undefined): boolean;
  /** Whether the edge is still there. */
  alive(): boolean;
  write(next: MovedEdge): EdgeWrite;
  /** The gesture is over: focus goes back to the edge, which is `next` after a write. */
  done(next?: MovedEdge): void;
}

// A handle keeps its size on screen at any zoom (`--_z` is one over the zoom).
const STYLE = `
.fs-graph-edge-end{position:absolute;z-index:3;box-sizing:border-box;width:12px;height:12px;margin:-6px 0 0;margin-inline-start:-6px;scale:var(--_z,1);border:2px solid var(--fs-graph-focus,var(--fs-ring,#0c66e4));border-radius:3px;background:var(--fs-graph-node,var(--fs-card-bg,var(--fs-bg,#fff)));cursor:move;touch-action:none}
.fs-graph-edge-end::after{content:"";position:absolute;inset:-8px}
.fs-graph-edge[data-moving],.fs-graph-edge[data-moving]>*{pointer-events:none}
.fs-graph-edge[data-moving]>*{opacity:0}
@media print{.fs-graph-edge-end{display:none}}
@media (forced-colors:active){.fs-graph-edge-end{border-color:Highlight}}
`;

const same = (a: MovedEdge, b: MovedEdge): boolean => a.source === b.source && a.target === b.target && a.kind === b.kind && a.sourcePort === b.sourcePort && a.targetPort === b.targetPort;

/** Writes edge `was` as `next`, its other values kept, in one transaction. A list entry goes to the list of its new owner. */
function rewrite(home: EdgeHome, edges: readonly GraphEdge[], was: GraphEdge, next: MovedEdge): EdgeWrite {
  const no = refusal(edges.filter((e) => e.id !== was.id), next.source, next.target, next.kind, next, home.acyclic);
  if (no) return no;
  const { owner, index } = home.at().get(was.id)!;
  const { list, fields, out } = home;
  home.store.transact((d) => {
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
  }, { origin: 'user' });
  return null;
}

/**
 * Moves an end of the focused edge to another node or port: by a handle at each end, or with `S` for the start and `T`
 * for the end and then the keys of a connect. Pass it as `GraphOptions.reconnect`. The edge keeps its other values, and
 * its id where edges have one of their own (`storeEdges`). One undo step; `canConnect` is asked first.
 */
export const graphReconnect = <R>(graph: GraphPartContext<R>): GraphPart => {
  const msgs = editMessages(graph);
  const edges = graph.options.fields.edges as EdgeAccessor | undefined;
  const home = edgeHome(graph);
  const able = Boolean(edges?.writable && (home || edges.reconnect));
  adoptStyle(graph.root, STYLE);
  const doc = graph.root.ownerDocument;
  const handles = (['source', 'target'] as const).map((end) => {
    const el = doc.createElement('div');
    el.className = 'fs-graph-edge-end';
    el.dataset['end'] = end;
    el.setAttribute('aria-hidden', 'true');
    return el;
  });
  /** The focused edge as it is drawn, where a group can stand for an end inside it, and as it is stored. */
  const focused = (): readonly [GraphEdge, GraphEdge] | undefined => {
    const f = graph.focused(), { edges: shown, lines } = graph.scene();
    const drawn = able && f && 'edge' in f && !lines.has(f.edge) ? shown.get(f.edge) : undefined;
    const stored = drawn && edges!.read().find((e) => e.id === drawn.id);
    return stored && [drawn, stored];
  };
  const start = (end: 'source' | 'target', pointer?: number): boolean => {
    const at = focused();
    if (!at) return false;
    const [drawn, stored] = at;
    const locked = [stored.source, stored.target].find((id) => !graph.editable(id));
    if (locked !== undefined) return graph.sayLocked(locked);
    const other = end === 'target' ? 'source' : 'target';
    const from = drawn[other];
    const fromPort = stored[`${other}Port`], toPort = stored[`${end}Port`];
    const { id: _, sourcePort: __, targetPort: ___, ...ends } = stored;
    const moved: MovedEnd = {
      id: stored.id,
      text: msgs.reconnecting(graph.edgeName(stored.id), end),
      at: (node, port) => ({ ...ends, [end]: node, ...portsOf({ [`${other}Port`]: fromPort, [`${end}Port`]: port }) }),
      same: (node, port) => node === drawn[end] && port === toPort,
      // A list gives the id of an edge to the next one when it goes, so the ends are compared too.
      alive: () => edges!.read().some((e) => e.id === stored.id && e.source === stored.source && e.target === stored.target),
      write: (next) => (edges!.reconnect ? edges!.reconnect(stored.id, end, next[end], next[`${end}Port`]) : rewrite(home!, edges!.read(), stored, next)),
      done(next) {
        const all = edges!.read();
        const id = next ? (all.find((e) => e.id === stored.id && e[end] === next[end]) ?? all.find((e) => same(e, next)))?.id : stored.id;
        const e = graph.scene().edges.get(id!);
        if (e) graph.focusEdge(e.id, from, e.source === from ? 'out' : 'in');
        else graph.focusNode(from);
      },
    };
    const keys = pointer === undefined;
    graph.moveEnd({ from, to: keys ? drawn[end] : undefined, fromPort, toPort: keys ? toPort : undefined, moved }, pointer);
    return true;
  };
  return {
    help: msgs.reconnectHelp,
    key(e) {
      const k = e.key.toLowerCase();
      return (k === 's' || k === 't') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && start(k === 's' ? 'source' : 'target');
    },
    edge(el, ends) {
      const at = focused();
      const shown = at && graph.editable(at[1].source) && graph.editable(at[1].target);
      handles.forEach((h, i) => {
        h.style.insetInlineStart = `${ends[i]!.x}px`;
        h.style.top = `${ends[i]!.y}px`;
        if (!shown) h.remove();
        else if (h.parentNode !== el) el.append(h);
      });
    },
    press(e) {
      const i = handles.indexOf(e.target as HTMLDivElement);
      // Focus stays on the edge, which holds the handle.
      if (i >= 0) e.preventDefault();
      return i >= 0 && start(i ? 'target' : 'source', e.pointerId);
    },
  };
};
