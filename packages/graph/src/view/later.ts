/// <reference lib="dom" />
import type { Id } from '@flowact/data';
import type { EdgeId } from '../contract.ts';
import { layered } from '../layered.ts';
import type { GraphLayoutMessages } from '../layout-messages.ts';
import { center, type EdgePath, type GraphLayout, type LayoutGraph, type NodeBox } from '../layout.ts';

/** `GraphOptions.layout`: the layout, or a Promise of it. */
type Layout = (graph: LayoutGraph, previous: GraphLayout | null) => GraphLayout | Promise<GraphLayout>;

/** The gap a node without a place keeps from the one it is put under, zoom 1 CSS px. */
const GAP = 24;
/** How long a layout takes before the graph says that it is busy, ms. */
const PATIENCE = 400;

/**
 * A layout of `graph` out of `base`, one of the graph as it was when it had the ends `ends`: nodes stay where they are, a
 * new one goes between those it joins, or under the only one or its parent, or under everything, and an edge keeps its
 * path while it joins the same two boxes.
 */
export function stay(graph: LayoutGraph, base: GraphLayout | null, ends: ReadonlyMap<EdgeId, readonly [Id, Id]>): GraphLayout {
  const nodes = new Map<Id, NodeBox>();
  const groups = new Set(graph.nodes.map((n) => n.parent));
  const kept = new Set<Id>();
  let bottom = 0;
  for (const { id, width, height } of graph.nodes) {
    const b = base?.nodes.get(id);
    if (!b) continue;
    // A group that was opened or closed, and a node of another size, keeps only its corner.
    const as = groups.has(id) || (b.width === width && b.height === height) ? b : { ...b, width, height };
    if (as === b) kept.add(id);
    nodes.set(id, as);
    bottom = Math.max(bottom, b.y + as.height + GAP);
  }
  const known = new Map(nodes);
  const joined = new Map<Id, NodeBox[]>();
  for (const { source, target } of graph.edges) for (const [id, other] of [[source, target], [target, source]] as const) {
    const b = known.get(other);
    if (b && !known.has(id)) joined.set(id, [...(joined.get(id) ?? []), b]);
  }
  for (const { id, width, height, parent } of graph.nodes) {
    if (nodes.has(id)) continue;
    const by = joined.get(id) ?? [known.get(parent!) ?? []].flat(), mean = (at: (b: NodeBox) => number): number => by.reduce((n, b) => n + at(b), 0) / by.length;
    const x = by.length ? mean((b) => b.x + b.width / 2) - width / 2 : 0;
    const y = by.length > 1 ? mean((b) => b.y + b.height / 2) - height / 2 : by.length ? by[0]!.y + by[0]!.height + GAP : bottom;
    nodes.set(id, { x, y, width, height });
    if (!by.length) bottom += height + GAP;
  }
  const edges = new Map<EdgeId, EdgePath>();
  for (const e of graph.edges) {
    const path = base?.edges.get(e.id), was = ends.get(e.id);
    // Without a base the graph is not shown, and a route around other boxes would be work for nothing.
    if (!base) edges.set(e.id, { points: [e.source, e.target].map((id) => center(nodes.get(id)!)), reversed: false });
    if (path && was?.[0] === e.source && was[1] === e.target && kept.has(e.source) && kept.has(e.target)) edges.set(e.id, path);
  }
  return { nodes, edges, parents: new Map([...(base?.parents ?? [])].filter(([id]) => kept.has(id))), width: 0, height: 0 };
}

/**
 * Runs a `layout` for the view, which needs a layout at once. While a Promise is open the nodes stay where they are
 * (`stay`), and `arrived` draws the graph again with what it gave; `first` tells that there was none before. A result
 * older than the one shown is dropped, and so is the failure of a layout that is not the newest one.
 */
export function laterLayout(layout: Layout, { root, canvas, container, msgs, say, arrived, again }: {
  readonly root: HTMLElement;
  readonly canvas: HTMLElement;
  readonly container: ((id: Id) => 'group' | 'lane' | undefined) | undefined;
  readonly msgs: GraphLayoutMessages;
  readonly say: (text: string) => void;
  readonly arrived: (first: boolean) => void;
  readonly again: () => void;
}): { readonly run: (graph: LayoutGraph) => GraphLayout; destroy(): void } {
  const doc = root.ownerDocument;
  /** The newest layout asked for, and the one shown. */
  let [asked, shown] = [0, 0];
  let last: GraphLayout | null = null;
  let ends: ReadonlyMap<EdgeId, readonly [Id, Id]> = new Map();
  /** A result that `arrived` is drawing. */
  let fresh = false;
  let note: HTMLElement | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let told = false;
  const show = (text: string, retry?: HTMLElement): void => {
    say(text);
    if (!note) {
      note = doc.createElement('div');
      note.className = 'fs-graph-note';
      root.before(note);
    }
    const box = doc.createElement('div');
    box.append(text, ...(retry ? [retry] : []));
    note.replaceChildren(box);
  };
  const clear = (): void => {
    clearTimeout(timer);
    timer = undefined;
    note?.remove();
    note = undefined;
  };
  const settle = (): void => {
    clear();
    canvas.removeAttribute('aria-busy');
    canvas.style.visibility = '';
  };
  const keep = (graph: LayoutGraph, to: GraphLayout): void => {
    last = to;
    ends = new Map(graph.edges.map((e) => [e.id, [e.source, e.target]]));
  };
  return {
    run(graph) {
      if (fresh) return stay(graph, last, ends);
      const mine = ++asked;
      const answer = layout(graph, last);
      if (!('then' in answer)) {
        shown = mine;
        keep(graph, answer);
        settle();
        return answer;
      }
      const draw = (to: GraphLayout): void => {
        const first = !last;
        keep(graph, to);
        fresh = true;
        try {
          arrived(first);
        } finally {
          fresh = false;
        }
      };
      answer.then((to) => {
        const lost = graph.nodes.find((n) => !to.nodes.has(n.id));
        if (lost) throw new RangeError(`layout: no box for node ${String(lost.id)}`);
        return to;
      }).then((to) => {
        if (mine <= shown) return;
        shown = mine;
        if (mine === asked) {
          settle();
          if (told) say(msgs.arranged);
          told = false;
        }
        draw(to);
      }, (error: unknown) => {
        if (mine !== asked) return;
        shown = mine;
        settle();
        told = false;
        // Nothing to stay at: the graph's own layout is better than none.
        if (!last) draw(layered(graph, { ...(container && { container }) }));
        const retry = doc.createElement('button');
        Object.assign(retry, { type: 'button', className: 'fs-btn', textContent: msgs.retry });
        Object.assign(retry.dataset, { variant: 'outline', size: 'xs' });
        retry.addEventListener('click', () => {
          root.focus({ preventScroll: true });
          again();
        });
        show(msgs.arrangeFailed(error), retry);
        doc.defaultView?.reportError(error);
      });
      canvas.setAttribute('aria-busy', 'true');
      if (!last) canvas.style.visibility = 'hidden';
      // Of several in a row the first one's time counts. The note of one that failed goes.
      if (!told && !timer) {
        clear();
        timer = setTimeout(() => {
          told = true;
          show(msgs.arranging);
        }, PATIENCE);
      }
      return stay(graph, last, ends);
    },
    destroy() {
      clear();
      asked = shown = Infinity;
    },
  };
}
