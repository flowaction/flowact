/// <reference lib="dom" />
import type { Id } from '@flowact/data';
import { icon } from '@flowact/time-editor/icons';
import { adoptStyle } from '../adopt-style.ts';
import { pointOf, portsOf, readField, sizeOf, withPoint, writeField, type EdgeId, type GraphEdge, type Point } from '../contract.ts';
import { cannotConnect } from '../edit-messages.ts';
import { DEFAULT_INSERT_MESSAGES } from '../insert-messages.ts';
import { center, portPoint, type NodeBox } from '../layout.ts';
import type { PaletteEntry } from './graph.ts';
import { addEdge, edgeHome, moveEdge, writeBoth, type GraphPart, type GraphPartContext } from './part.ts';
import type { MovedEdge } from './reconnect.ts';
import { edgesIn } from './scene.ts';

/** Putting a node into an edge (`GraphOptions.insert`). */
export type GraphInsert<R> = (graph: GraphPartContext<R>) => GraphPart;

// The button keeps its size on screen at any zoom (`--_z` is one over the zoom).
const STYLE = `
.fs-graph-insert{position:absolute;z-index:3;display:grid;place-items:center;box-sizing:border-box;width:24px;height:24px;margin:-12px 0 0;margin-inline-start:-12px;padding:0;scale:var(--_z,1);border:1px solid var(--fs-graph-edge,var(--fs-time-dependency,#626f86));border-radius:50%;background:var(--fs-graph-node,var(--fs-card-bg,var(--fs-bg,#fff)));color:var(--fs-graph-text,var(--fs-fg,#262626));cursor:pointer}
.fs-graph-insert:is(:hover,:focus-visible){border-color:var(--fs-graph-focus,var(--fs-ring,#0c66e4));color:var(--fs-graph-focus,var(--fs-ring,#0c66e4))}
.fs-graph-insert:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-graph-focus,var(--fs-ring,#0c66e4));outline-offset:1px}
.fs-graph-insert .fs-icon{width:14px;height:14px}
@media print{.fs-graph-insert{display:none}}
`;
/** The least room on each side of a node put between two others, zoom 1 CSS px. */
const GAP = 40;
/** How near an edge a pointer has to be for its button to show, and how far from the button it may go, px on screen. */
const NEAR = 8;
const HOLD = 20;

const gapTo = (p: Point, [a, b]: readonly [Point, Point]): number => {
  const [dx, dy] = [b.x - a.x, b.y - a.y], l = dx * dx + dy * dy;
  const t = l ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};

/**
 * Puts a node into an edge: by a button that shows on the edge under the pointer and on the focused one, or with `N` on
 * a focused edge. Pass it as `GraphOptions.insert`. The node is an entry of `palette`, asked for when there are several.
 * The edge keeps its values and ends at the new node, and a second one goes on from there, in one undo step; `canConnect`
 * is asked about both. Between two nodes with a position the new one gets one too, and what is past it makes room.
 */
export const graphInsert = <R>(graph: GraphPartContext<R>): GraphPart => {
  const { root, stage, side, options, messages } = graph;
  const { store, fields, palette = [], kinds = [] } = options;
  const { position } = fields;
  const msgs = { ...DEFAULT_INSERT_MESSAGES, ...options.messages };
  const home = edgeHome(graph);
  const able = home !== undefined && palette.length > 0;
  const doc = root.ownerDocument;
  adoptStyle(root, STYLE);
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'fs-graph-insert';
  button.tabIndex = -1;
  button.append(icon(root, 'plus', options.icons));
  /** The edge under the pointer, and the one the button is on. */
  let hovered: EdgeId | undefined;
  let on: EdgeId | undefined;
  let at: Point = { x: 0, y: 0 };

  /** Edge `id` as it is stored. Hierarchy lines are not. */
  const stored = (id: EdgeId): GraphEdge | undefined => (able && !graph.scene().lines.has(id) ? fields.edges!.read().find((e) => e.id === id) : undefined);
  const locked = (e: GraphEdge): Id | undefined => [e.source, e.target].find((id) => !graph.editable(id));
  const legs = (id: EdgeId): (readonly [Point, Point])[] => {
    const { points } = graph.scene().layout.edges.get(id)!;
    return points.slice(1).map((p, i) => [points[i]!, p]);
  };
  /** The edges within `r` of `p`, the nearest first. */
  const near = (p: Point, r: number): EdgeId[] =>
    edgesIn(graph.scene(), { x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r })
      .map((id) => [id, Math.min(...legs(id).map((leg) => gapTo(p, leg)))] as const)
      .filter(([, d]) => d <= r)
      .sort((a, b) => a[1] - b[1])
      .map(([id]) => id);

  /** Where the button of edge `id` goes: on its longest stretch in view that is no other edge's too, clear of its text. */
  const spot = (id: EdgeId): Point | undefined => {
    const v = graph.view();
    const clip = (p: Point): Point => ({ x: Math.min(v.x + v.width, Math.max(v.x, p.x)), y: Math.min(v.y + v.height, Math.max(v.y, p.y)) });
    let best: { readonly p: Point; readonly flat: boolean } | undefined;
    let most = 0;
    for (const [a, b] of legs(id)) {
      const flat = a.y === b.y;
      // What a right-angled stretch shows; one out of view across it shows nothing.
      const [p, q] = flat || a.x === b.x ? [clip(a), clip(b)] : [a, b];
      if (flat ? p.y !== a.y : p.x !== a.x && a.x === b.x) continue;
      const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, length = Math.hypot(q.x - p.x, q.y - p.y);
      const score = length && length + (near(mid, 0.5).some((x) => x !== id) ? 0 : 1e6);
      if (score > most) [most, best] = [score, { p: mid, flat }];
    }
    const text = graph.label(id);
    if (!best || !text) return best?.p;
    const r = 18 / graph.zoom(), { p, flat } = best;
    if (Math.abs(p.x - text.x) >= text.half + r || Math.abs(p.y - text.y) >= 8 + r) return p;
    return flat ? { x: text.x + text.half + r, y: p.y } : { x: p.x, y: text.y + 8 + r };
  };
  const place = (): void => {
    const f = graph.focused(), { edges, origin } = graph.scene();
    const id = [hovered, f && 'edge' in f ? f.edge : undefined].find((x) => {
      const e = x !== undefined && edges.has(x) ? stored(x) : undefined;
      return e && locked(e) === undefined;
    });
    const p = id === undefined || graph.busy() ? undefined : spot(id);
    if (!p) {
      on = undefined;
      return button.remove();
    }
    if (on !== id) button.setAttribute('aria-label', msgs.insertNode(graph.edgeName(id!)));
    [on, at] = [id, p];
    button.style[side] = `${p.x + origin.x}px`;
    button.style.top = `${p.y + origin.y}px`;
    if (button.parentNode !== stage) stage.append(button);
  };
  const hover = (e: MouseEvent): void => {
    const target = e.target as Element;
    if (button.contains(target) || e.buttons) return;
    const p = graph.at({ x: e.clientX, y: e.clientY }), zoom = graph.zoom();
    const was = hovered;
    if (hovered === undefined || on !== hovered || Math.hypot(p.x - at.x, p.y - at.y) > HOLD / zoom) hovered = graph.idOf(target) === undefined ? near(p, NEAR / zoom)[0] : undefined;
    if (hovered !== was) place();
  };
  // A finger shows the button with a tap, and a mouse with its button up by being there.
  const moved = (e: PointerEvent): void => void (e.pointerType !== 'touch' && hover(e));
  // A finger that lifts has left too, and its click is still to come.
  const left = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    hovered = undefined;
    place();
  };
  root.addEventListener('pointermove', moved);
  root.addEventListener('pointerleave', left);
  root.addEventListener('click', hover);
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    if (on !== undefined) ask(on);
  });

  /** The place of a node of `size` between the ends of `e`, and how far the nodes past it move to make room. */
  const room = (e: GraphEdge, width: number, height: number): { readonly box: NodeBox; readonly moves: ReadonlyMap<Id, Point> } | undefined => {
    if (!position) return undefined;
    const points = [e.source, e.target].map((id) => pointOf(store.get(id)!, position));
    if (!points[0] || !points[1]) return undefined;
    const size = { width, height }, { layout } = graph.scene();
    const boxOf = (id: Id, p: Point): NodeBox => layout.nodes.get(id) ?? { ...p, ...((fields.size && sizeOf(store.get(id)!, fields.size)) ?? graph.nodeSize()) };
    const [a, b] = [boxOf(e.source, points[0]), boxOf(e.target, points[1])];
    const moves = new Map<Id, Point>();
    if (e.source === e.target) return { box: { x: a.x, y: a.y + a.height + GAP, width, height }, moves };
    const [p, q] = [center(a), center(b)];
    const gx = Math.max(b.x - a.x - a.width, a.x - b.x - b.width), gy = Math.max(b.y - a.y - a.height, a.y - b.y - b.height);
    const [k, j, s, t] = gx >= gy ? (['x', 'y', 'width', 'height'] as const) : (['y', 'x', 'height', 'width'] as const);
    const ahead = q[k] >= p[k] ? 1 : -1, gap = Math.max(gx, gy), all = Math.max(gap, size[s] + 2 * GAP);
    const boxes: NodeBox[] = [];
    for (const id of store.ids()) {
      const own = pointOf(store.get(id)!, position);
      const n = own ? boxOf(id, own) : layout.nodes.get(id);
      if (!n) continue;
      const past = ahead > 0 ? n[k] >= b[k] : n[k] + n[s] <= b[k] + b[s];
      const to = own && past && all > gap && graph.editable(id) ? { ...n, [k]: n[k] + ahead * (all - gap) } : n;
      if (to !== n) moves.set(id, { x: Math.round(to.x), y: Math.round(to.y) });
      if (!graph.scene().containers.has(id)) boxes.push(to);
    }
    const along = ahead > 0 ? a[k] + a[s] + (all - size[s]) / 2 : a[k] - (all + size[s]) / 2;
    // In line with the next node, or else with the one before, or between them: where no other node is.
    // Limit: with a node in each of the three it lies on one; look further along the edge if that shows in real graphs.
    const places = [q[j], p[j], (p[j] + q[j]) / 2].map((mid): NodeBox => ({ width, height, [k]: Math.round(along), [j]: Math.round(mid - size[t] / 2) }) as unknown as NodeBox);
    const free = (c: NodeBox): boolean => boxes.every((n) => n.x >= c.x + width || n.x + n.width <= c.x || n.y >= c.y + height || n.y + n.height <= c.y);
    return { box: places.find(free) ?? places[0]!, moves };
  };

  const insert = (id: EdgeId, entry: PaletteEntry<R>, kind: string | undefined): void => {
    const e = stored(id);
    if (!e) return;
    const names = [graph.nameOf(e.source), graph.nameOf(e.target)] as const;
    let record = entry.create();
    const node = fields.id(record);
    // In the group of the node before it, or while that one is out of sight in a collapsed group, of the node after it.
    if (fields.parent !== undefined && readField<R, Id>(record, fields.parent) === undefined) {
      const { hidden } = graph.scene();
      const from = [e.source, e.target].find((x) => !hidden.has(x));
      const up = from === undefined ? undefined : readField<R, Id>(store.get(from)!, fields.parent);
      if (up !== undefined) record = writeField<R, Id>(record, fields.parent, up);
    }
    const size = (fields.size && sizeOf(record, fields.size)) ?? graph.nodeSize();
    const put = room(e, size.width, size.height);
    if (put) record = withPoint(record, position!, put.box);

    const ask = (q: MovedEdge, source: R, target: R, edge?: EdgeId): boolean => {
      const { source: _, target: __, ...rest } = q;
      return options.canConnect?.({ source, target, ...rest, ...(edge !== undefined && { edge }) }) !== false;
    };
    const { nodes } = graph.scene().layout;
    const middle = (x: Id): Point | undefined => nodes.has(x) ? center(nodes.get(x)!) : undefined;
    const [p, q] = [middle(e.source), middle(e.target)];
    const box = put?.box ?? { x: ((p?.x ?? 0) + (q?.x ?? 0) - size.width) / 2, y: ((p?.y ?? 0) + (q?.y ?? 0) - size.height) / 2, ...size };
    const ports = options.ports?.of(record) ?? [];
    /** The port of the new node for an end: the one named as the edge's own was, else the nearest, that may be joined. */
    const portFor = (was: string | undefined, to: Point | undefined, ok: (port: string | undefined) => boolean): string | undefined => {
      const far = (c: (typeof ports)[number]): number => (to ? Math.hypot(portPoint(box, c).x - to.x, portPoint(box, c).y - to.y) : 0);
      const own = [...ports].sort((a, b) => far(a) - far(b)).map((c) => c.id);
      return [...(was === undefined || own.includes(was) ? [was] : []), ...own].find(ok);
    };
    const first = (port: string | undefined): MovedEdge => ({ source: e.source, target: node, ...(e.kind !== undefined && { kind: e.kind }), ...portsOf({ ...(e.sourcePort !== undefined && { sourcePort: e.sourcePort }), ...(port !== undefined && { targetPort: port }) }) });
    const next = (port: string | undefined): MovedEdge => ({ source: node, target: e.target, ...(kind !== undefined && { kind }), ...portsOf({ ...(port !== undefined && { sourcePort: port }), ...(e.targetPort !== undefined && { targetPort: e.targetPort }) }) });
    const [from, to] = [store.get(e.source)!, store.get(e.target)!];
    const into = first(portFor(e.targetPort, p, (port) => ask(first(port), from, record, e.id)));
    const on = next(portFor(e.sourcePort, q, (port) => ask(next(port), record, to)));
    const no = options.messages?.cannotConnect ?? cannotConnect;
    if (!ask(into, from, record, e.id)) return graph.say(no(messages.edge(names[0], entry.label, e.kind, [])));
    if (!ask(on, record, to)) return graph.say(no(messages.edge(entry.label, names[1], kind, [])));
    const write = (): void =>
      writeBoth(
        graph,
        (d) => {
          d.add(record);
          for (const [x, point] of put?.moves ?? []) d.update(x, (r) => withPoint(r, position!, point));
        },
        (d) => {
          moveEdge(home!, d, e, into);
          addEdge(home!, d, on);
        },
      );
    if (graph.write(write, graph.edgeName(id), msgs.inserted(entry.label, ...names))) graph.settle(node);
  };

  /** Asks for the node and the kind when there is a choice, then puts it in. */
  const ask = (id: EdgeId): void => {
    const e = stored(id);
    const no = e && locked(e);
    if (!e) return;
    if (no !== undefined) return void graph.sayLocked(no);
    if (palette.length === 1 && kinds.length < 2) return insert(id, palette[0]!, kinds[0]);
    const pick = doc.createElement('select');
    pick.append(...kinds.map((k) => Object.assign(doc.createElement('option'), { textContent: k })));
    const label = doc.createElement('label');
    label.append(msgs.insertKind, pick);
    const drawn = graph.scene().edges.get(id)!, f = graph.focused();
    const back = f && 'edge' in f && f.edge === id ? f : { from: drawn.source, dir: 'out' as const };
    /** A list gives the id of an edge to the next one when it goes, so the ends are compared too. */
    const same = (): boolean => {
      const now = stored(id);
      return now?.source === e.source && now.target === e.target;
    };
    graph.choose(
      msgs.insertNode(graph.edgeName(id)),
      palette.map((entry) => [entry.label, () => (same() ? insert(id, entry, kinds.length ? pick.value : undefined) : graph.say(messages.refused(undefined, entry.label)))]),
      () => (same() && graph.scene().edges.has(id) ? graph.focusEdge(id, back.from, back.dir) : graph.focusNode(back.from)),
      kinds.length > 1 ? label : undefined,
    );
  };

  return {
    help: able ? msgs.insertHelp : '',
    key(e) {
      const f = graph.focused();
      if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !f || !('edge' in f) || !stored(f.edge)) return false;
      ask(f.edge);
      return true;
    },
    // No drag starts here, and focus stays where it is.
    press(e) {
      if (!button.contains(e.target as Node)) return false;
      e.preventDefault();
      return true;
    },
    place,
    destroy() {
      root.removeEventListener('pointermove', moved);
      root.removeEventListener('pointerleave', left);
      root.removeEventListener('click', hover);
    },
  };
};
