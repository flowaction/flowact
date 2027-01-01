/// <reference lib="dom" />
import type { Id } from '@flowact/data';
import { withPoint, type Point } from '../contract.ts';
import type { NodeBox } from '../layout.ts';
import { adoptStyle } from '../adopt-style.ts';
import { DEFAULT_SNAP_MESSAGES, type GraphSideName } from '../snap-messages.ts';
import { targets, type GraphPart, type GraphPartContext } from './part.ts';
import { nodesIn } from './scene.ts';

/** What nodes are lined up at: their start (left, and right in a right-to-left graph), center or end, or their top, middle or bottom. */
export type GraphAlign = 'start' | 'center' | 'end' | 'top' | 'middle' | 'bottom';

export interface GraphSnapOptions {
  /** Lines a moved node up with the nodes in view, and draws the line. Default true. */
  readonly guides?: boolean;
  /** The step of the grid a moved node's top start corner stays on, zoom 1 CSS px. Default none. */
  readonly grid?: number;
  /** How near a line a dragged node has to come, CSS px on the screen. Default 6. */
  readonly distance?: number;
}

/** Lining nodes up (`GraphOptions.snap`). */
export type GraphSnap<R> = (graph: GraphPartContext<R>) => GraphPart & {
  /** Where a drag that would put node `id` at `b` puts it, and draws the lines it is on. `moving` go with it. */
  drag(id: Id, moving: ReadonlyMap<Id, NodeBox>, b: NodeBox): NodeBox;
  /** Where an arrow key takes node `id` from `b`: `dx` and `dy` are -1, 0 or 1, and `step` is the step without a grid. */
  step(id: Id, moving: ReadonlyMap<Id, NodeBox>, b: NodeBox, dx: number, dy: number, step: number): NodeBox;
  /** What the moved node is in line with, as text; empty for nothing. */
  lined(): string;
  /** The move is over, or goes on without snapping: takes the lines away. */
  clear(): void;
  align(ids: readonly Id[], to: GraphAlign): void;
  distribute(ids: readonly Id[], axis: 'x' | 'y'): void;
  /** The title of what `ask` opens. */
  readonly title: string;
  /** Asks which of these to do with `ids`. */
  ask(ids: readonly Id[], back: Id | undefined): void;
  /** Those of `ids` that can be moved. */
  able(ids: readonly Id[]): readonly Id[];
};

const SIDES = { x: ['start', 'center', 'end'], y: ['top', 'middle', 'bottom'] } as const;
const SIZE = { x: 'width', y: 'height' } as const;
type Axis = 'x' | 'y';

/** Start, center and end of `b` on an axis. */
const stops = (b: NodeBox, axis: Axis): readonly number[] => [0, 0.5, 1].map((k) => b[axis] + b[SIZE[axis]] * k);

/** A line two nodes share: where it is, which of the moved node's stops is on it, and the nearest node it is shared with. */
export interface Line {
  readonly at: number;
  readonly stop: number;
  readonly id: Id;
  /** How far the moved node is from it. */
  readonly d: number;
}

/**
 * The line of `others` that an edge of `b` on `axis` comes nearest to, or its center for a center, with `d` from `from`
 * to `to`. Of two as near, the one of the node nearest to `b`.
 */
export function lineOf(b: NodeBox, others: ReadonlyMap<Id, NodeBox>, axis: Axis, from: number, to: number): Line | undefined {
  const own = stops(b, axis);
  const far = (o: NodeBox): number => Math.hypot(o.x + o.width / 2 - b.x - b.width / 2, o.y + o.height / 2 - b.y - b.height / 2);
  let best: Line | undefined;
  for (const [id, o] of others) {
    const theirs = stops(o, axis);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      // An edge in line with a center means nothing to the eye.
      if ((i === 1) !== (j === 1)) continue;
      const d = theirs[j]! - own[i]!;
      if (d < from || d > to) continue;
      const nearer = best && Math.abs(d) - Math.abs(best.d);
      if (nearer === undefined || nearer < 0 || (nearer === 0 && best!.id !== id && far(o) < far(others.get(best!.id)!))) best = { at: theirs[j]!, stop: i, id, d };
    }
  }
  return best;
}

/** Where each of `boxes` starts on `axis` when they have equal gaps, the first and the last staying. */
export function spread(boxes: ReadonlyMap<Id, NodeBox>, axis: Axis): Map<Id, number> {
  const size = SIZE[axis];
  const sorted = [...boxes].sort(([, a], [, b]) => a[axis] - b[axis] || a[size] - b[size]);
  const first = sorted[0]![1][axis], last = sorted.at(-1)![1][axis];
  const gap = (last - first - sorted.slice(0, -1).reduce((n, [, b]) => n + b[size], 0)) / (sorted.length - 1);
  let at = first;
  return new Map(sorted.map(([id, b]) => {
    const start = at;
    at += b[size] + gap;
    return [id, Math.round(start)];
  }));
}

/** Where each of `boxes` starts when they are lined up at `to` of the box around them all. */
export function lineUp(boxes: ReadonlyMap<Id, NodeBox>, to: GraphAlign): { readonly axis: Axis; readonly at: Map<Id, number> } {
  const axis = (SIDES.x as readonly string[]).includes(to) ? 'x' : 'y';
  const k = (SIDES[axis] as readonly string[]).indexOf(to) / 2;
  const all = [...boxes.values()];
  const start = Math.min(...all.map((b) => b[axis])), end = Math.max(...all.map((b) => b[axis] + b[SIZE[axis]]));
  return { axis, at: new Map([...boxes].map(([id, b]) => [id, Math.round(start + (end - start - b[SIZE[axis]]) * k)])) };
}

// A line keeps its width on screen at any zoom (`--_z` is one over the zoom).
const STYLE = `
.fs-graph-guide{position:absolute;z-index:3;background:var(--fs-graph-guide,var(--fs-graph-selected,var(--fs-selection-line,#2563eb)));pointer-events:none}
.fs-graph-guide[data-axis=x]{width:calc(1px * var(--_z,1))}
.fs-graph-guide[data-axis=y]{height:calc(1px * var(--_z,1))}
@media print{.fs-graph-guide{display:none}}
@media (forced-colors:active){.fs-graph-guide{background:Highlight;forced-color-adjust:none}}
`;

/**
 * Lines nodes up. A moved node snaps to the edges and centers of the nodes in view, which a line shows, or to a grid,
 * and `A` aligns or distributes the selected nodes. Pass `graphSnap()` as `GraphOptions.snap`.
 */
export const graphSnap = ({ guides = true, grid, distance = 6 }: GraphSnapOptions = {}) => <R>(graph: GraphPartContext<R>): ReturnType<GraphSnap<R>> => {
  const { root, stage, side, options: { store, fields } } = graph;
  const msgs = { ...DEFAULT_SNAP_MESSAGES, ...graph.options.messages };
  adoptStyle(root, STYLE);
  const screen = (to: GraphAlign): GraphSideName => (to === 'start' ? (side === 'left' ? 'left' : 'right') : to === 'end' ? (side === 'left' ? 'right' : 'left') : to);
  const lines = { x: root.ownerDocument.createElement('div'), y: root.ownerDocument.createElement('div') };
  for (const axis of ['x', 'y'] as const) {
    lines[axis].className = 'fs-graph-guide';
    lines[axis].dataset['axis'] = axis;
  }
  let text = '';
  const clear = (): void => {
    text = '';
    lines.x.remove();
    lines.y.remove();
  };
  /** The nodes in view a moved one can line up with. An open container is not one: its box follows what it holds. */
  const near = (id: Id, moving: ReadonlyMap<Id, NodeBox>): ReadonlyMap<Id, NodeBox> => {
    const scene = graph.scene();
    return new Map(guides ? nodesIn(scene, graph.view()).filter((x) => x !== id && !moving.has(x) && !scene.containers.has(x)).map((x) => [x, scene.layout.nodes.get(x)!]) : []);
  };
  /** Draws the lines `b` is on. */
  const show = (b: NodeBox, others: ReadonlyMap<Id, NodeBox>): void => {
    clear();
    const { origin } = graph.scene();
    const said: string[] = [];
    for (const axis of ['x', 'y'] as const) {
      const line = lineOf(b, others, axis, -0.01, 0.01);
      if (!line) continue;
      // From the first to the last of all the nodes on the line.
      const cross = axis === 'x' ? 'y' : 'x', size = SIZE[cross];
      let from = b[cross], to = from + b[size];
      for (const o of others.values()) {
        if (!stops(o, axis).some((v) => Math.abs(v - line.at) < 0.01)) continue;
        from = Math.min(from, o[cross]);
        to = Math.max(to, o[cross] + o[size]);
      }
      const { style } = lines[axis];
      style[side] = `${(axis === 'x' ? line.at : from) + origin.x}px`;
      style.top = `${(axis === 'x' ? from : line.at) + origin.y}px`;
      style[size] = `${to - from}px`;
      stage.append(lines[axis]);
      said.push(msgs.lined(screen(SIDES[axis][line.stop]!), graph.nameOf(line.id)));
    }
    text = said.join('. ');
  };

  const able = (ids: readonly Id[]): Id[] => [...new Set(ids)].filter((id) => graph.scene().order.has(id) && graph.movable(id));
  const boxes = (ids: readonly Id[]): Map<Id, NodeBox> => new Map(able(ids).map((id) => [id, graph.scene().layout.nodes.get(id)!]));
  /** Moves the nodes that are not there yet, as one undo step. */
  const put = (all: ReadonlyMap<Id, NodeBox>, axis: Axis, at: ReadonlyMap<Id, number>, said: string): void => {
    const moved = [...at].filter(([id, v]) => Math.round(all.get(id)![axis]) !== v);
    const point = (id: Id, v: number): Point => {
      const { x, y } = all.get(id)!;
      return { x: Math.round(x), y: Math.round(y), [axis]: v };
    };
    if (!moved.length) return graph.say(said);
    graph.write(
      () => graph.step(() => store.transact((d) => moved.forEach(([id, v]) => d.update(id, (r) => withPoint(r, fields.position!, point(id, v)))), { origin: 'user' })),
      graph.namesOf(moved.map(([id]) => id)),
      said,
    );
  };
  const align = (ids: readonly Id[], to: GraphAlign): void => {
    const all = boxes(ids);
    if (all.size < 2) return graph.say(msgs.alignFew);
    const { axis, at } = lineUp(all, to);
    put(all, axis, at, msgs.aligned(graph.namesOf([...all.keys()]), screen(to)));
  };
  const distribute = (ids: readonly Id[], axis: Axis): void => {
    const all = boxes(ids);
    if (all.size < 3) return graph.say(msgs.alignFew);
    put(all, axis, spread(all, axis), msgs.distributed(graph.namesOf([...all.keys()]), axis));
  };
  const ask = (ids: readonly Id[], back: Id | undefined): void => {
    const { length } = able(ids);
    if (length < 2) return graph.say(msgs.alignFew);
    // The order the sides have on the screen, so the left one is first in a right-to-left graph too.
    const sides: readonly GraphAlign[] = [...(side === 'left' ? SIDES.x : SIDES.x.toReversed()), ...SIDES.y];
    graph.choose(
      msgs.align,
      [
        ...sides.map((to) => [msgs.alignTo(screen(to)), () => align(ids, to)] as const),
        ...(length > 2 ? (['x', 'y'] as const).map((axis) => [msgs.distribute(axis), () => distribute(ids, axis)] as const) : []),
      ],
      back,
    );
  };
  return {
    help: msgs.snapHelp,
    title: msgs.align,
    drag(id, moving, b) {
      const others = near(id, moving), reach = distance / graph.zoom();
      const to = (axis: Axis): number => {
        const line = lineOf(b, others, axis, -reach, reach);
        return line ? b[axis] + line.d : grid ? Math.round(b[axis] / grid) * grid : b[axis];
      };
      const at = { ...b, x: to('x'), y: to('y') };
      const was = text;
      show(at, others);
      if (text && text !== was) graph.say(text);
      return at;
    },
    step(id, moving, b, dx, dy, step) {
      const others = near(id, moving);
      const axis = dx ? 'x' : 'y', way = dx || dy;
      let v = b[axis] + way * step;
      if (grid) v = (way > 0 ? Math.floor(b[axis] / grid + 1e-6) + 1 : Math.ceil(b[axis] / grid - 1e-6) - 1) * grid;
      else {
        // A line on the way is where it stops: the same places a drag snaps to.
        const reach = way * (step - 0.5);
        const line = lineOf(b, others, axis, Math.min(way * 0.5, reach), Math.max(way * 0.5, reach));
        if (line) v = b[axis] + line.d;
      }
      const at = { ...b, [axis]: v };
      show(at, others);
      return at;
    },
    lined: () => text,
    clear,
    align,
    distribute,
    ask,
    able,
    key(e, at) {
      if (e.key.toLowerCase() !== 'a' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;
      const ids = targets(graph, at);
      if (!ids.length) return false;
      ask(ids, graph.idOf(at));
      return true;
    },
  };
};
