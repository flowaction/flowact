/// <reference lib="dom" />
import type { Id } from '@flowact/data';
import type { EdgeId, Point } from '../contract.ts';
import type { NodeBox } from '../layout.ts';
import { edgesIn, type Rect, type Scene } from './scene.ts';

/** What the graph hands its animation. Called by the graph, not by apps: it may gain and lose members in any release. */
export interface GraphMotionContext {
  readonly root: HTMLElement;
  scene(): Scene;
  /** What of the layout the scrollport shows. */
  view(): Rect;
  zoom(): number;
  /** The elements of the drawn nodes and edges. */
  readonly nodes: ReadonlyMap<Id, { readonly el: HTMLElement }>;
  readonly edges: ReadonlyMap<EdgeId, SVGPathElement>;
  /** The nodes whose place is in or near the view. */
  near(): readonly Id[];
  /** Where they are drawn now. */
  boxOf(id: Id): NodeBox;
  pointsOf(id: EdgeId): readonly Point[];
  /** Draws the graph as it is at this moment of the movement. */
  draw(): void;
}

/** What the graph keeps of its animation. */
export interface GraphMotion {
  readonly on: boolean;
  /** Where a node and an edge are drawn now that the layout puts at `to`. */
  box(id: Id, to: NodeBox): NodeBox;
  points(id: EdgeId, to: readonly Point[]): readonly Point[];
  /** What is drawn now though its place may be out of view. */
  readonly nodes: Iterable<Id>;
  readonly edges: Iterable<EdgeId>;
  /** Called before a layout: reads what is drawn. The result draws the new layout and starts the movement from there, or with `rest` goes on with the time left. */
  from(rest: boolean): () => void;
  /** The canvas was scrolled under what moves by this much of the layout: it stays where it is on the screen. */
  scrolled(dx: number, dy: number): void;
  /** Ends the movement without a draw. */
  end(): void;
  destroy(): void;
}

/** How the graph goes from one layout to the next (`GraphOptions.animation`). */
export type GraphAnimation = (graph: GraphMotionContext) => GraphMotion;

/** How long a movement takes, times the theme's `--fs-motion`. */
const MOTION_MS = 300;
/** The most nodes and edges that move: more would drop frames. */
const MOST = 1000;

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const between = (a: Point, b: Point, t: number): Point => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
const moved = (a: Point, b: Point): boolean => Math.abs(a.x - b.x) > 0.5 || Math.abs(a.y - b.y) > 0.5;

/** `points` with `n` of them: the ends stay first and last, and a bend in the middle is there more than once. */
export const padded = (points: readonly Point[], n: number): readonly Point[] => {
  const at = points.length >> 1;
  return points.length >= n ? points : [...points.slice(0, at), ...Array<Point>(n - points.length).fill(points[at]!), ...points.slice(at)];
};

/**
 * Nodes and edges slide from where they are to where a new layout puts them, in 300 ms, and new ones fade in. Pass
 * `graphAnimation()` as `GraphOptions.animation`. Nothing moves for a user who asks for reduced motion, where the theme
 * sets `--fs-motion` to 0, on the first draw, while a gesture runs or right after it, and past 1,000 nodes and edges.
 * The graph itself is at the new layout from the start: what is exported, printed or read is never half way.
 */
export const graphAnimation = (): GraphAnimation => (graph) => {
  const win = graph.root.ownerDocument.defaultView!;
  let nodes = new Map<Id, NodeBox>();
  let edges = new Map<EdgeId, readonly Point[]>();
  let on = false;
  let start = 0;
  let time = 0;
  let frame = 0;
  /** How far the movement is, 0 to 1. Read once a frame, so that all of a draw is of one moment. */
  let t = 0;
  const end = (): void => {
    on = false;
    win.cancelAnimationFrame(frame);
    nodes = new Map();
    edges = new Map();
  };
  const tick = (): void => {
    const done = Math.min(1, (win.performance.now() - start) / time);
    t = 1 - (1 - done) ** 3;
    if (done === 1) end();
    else frame = win.requestAnimationFrame(tick);
    graph.draw();
  };
  const length = (): number => {
    if (win.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
    const factor = parseFloat(win.getComputedStyle(graph.root).getPropertyValue('--fs-motion'));
    return MOTION_MS * (factor >= 0 ? factor : 1);
  };
  const corner = (): Point => ({ x: graph.view().x, y: graph.view().y });
  // The print is of the layout, not of the moment.
  const print = (): void => {
    if (!on) return;
    end();
    graph.draw();
  };
  win.addEventListener('beforeprint', print);
  return {
    get on() {
      return on;
    },
    get nodes() {
      return nodes.keys();
    },
    get edges() {
      return edges.keys();
    },
    box(id, to) {
      const a = nodes.get(id);
      return a ? { ...between(a, to, t), width: mix(a.width, to.width, t), height: mix(a.height, to.height, t) } : to;
    },
    points(id, to) {
      const a = edges.get(id);
      if (!a) return to;
      const n = Math.max(a.length, to.length), b = padded(to, n);
      return padded(a, n).map((p, i) => between(p, b[i]!, t));
    },
    from(rest) {
      const was = graph.scene(), seen = corner();
      const left = rest ? start + time - win.performance.now() : length();
      const boxes = new Map([...graph.nodes.keys()].map((id) => [id, graph.boxOf(id)]));
      const paths = new Map([...graph.edges.keys()].map((id) => [id, graph.pointsOf(id)]));
      end();
      if (left <= 0) return graph.draw;
      return () => {
        const { layout, edges: joined } = graph.scene(), now = corner();
        // From where it was on the screen, in the coordinates of the new layout.
        const [dx, dy] = [now.x - seen.x, now.y - seen.y];
        const shift = <P extends Point>(p: P): P => ({ ...p, x: p.x + dx, y: p.y + dy });
        let any = false;
        const near = graph.near();
        const added: Id[] = near.filter((id) => !was.order.has(id)), drawn: EdgeId[] = [];
        const fromOf = (id: Id): NodeBox | undefined => {
          const a = boxes.get(id) ?? was.layout.nodes.get(id);
          return a && shift(a);
        };
        for (const id of new Set([...boxes.keys(), ...near])) {
          const from = fromOf(id), b = layout.nodes.get(id);
          if (!from || !b) continue;
          any ||= moved(from, b) || from.width !== b.width || from.height !== b.height;
          nodes.set(id, from);
        }
        for (const id of new Set([...paths.keys(), ...edgesIn(graph.scene(), graph.view())])) {
          const e = joined.get(id), to = layout.edges.get(id)?.points, old = was.edges.get(id);
          if (!e || !to) continue;
          // An edge of a list gives its id to the next one when it goes.
          const a = old?.source === e.source && old.target === e.target ? (paths.get(id) ?? was.layout.edges.get(id)?.points) : undefined;
          if (a) {
            edges.set(id, a.map(shift));
            continue;
          }
          // A new one goes along with the nodes it joins.
          drawn.push(id);
          const [p, q] = [e.source, e.target].map((x) => {
            const from = fromOf(x), box = layout.nodes.get(x)!;
            return from ? { x: from.x - box.x, y: from.y - box.y } : { x: 0, y: 0 };
          }) as [Point, Point];
          edges.set(id, to.map((at, i) => {
            const by = between(p, q, i / (to.length - 1));
            return { x: at.x + by.x, y: at.y + by.y };
          }));
        }
        if (!any || nodes.size + edges.size > MOST) {
          end();
          return graph.draw();
        }
        on = true;
        [start, time, t] = [win.performance.now(), left, 0];
        frame = win.requestAnimationFrame(tick);
        graph.draw();
        for (const el of [...added.map((id) => graph.nodes.get(id)?.el), ...drawn.map((id) => graph.edges.get(id))]) el?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: left, easing: 'ease-in' });
      };
    },
    scrolled(dx, dy) {
      for (const [id, b] of nodes) nodes.set(id, { ...b, x: b.x + dx, y: b.y + dy });
      for (const [id, a] of edges) edges.set(id, a.map((p) => ({ x: p.x + dx, y: p.y + dy })));
    },
    end,
    destroy() {
      end();
      win.removeEventListener('beforeprint', print);
    },
  };
};
