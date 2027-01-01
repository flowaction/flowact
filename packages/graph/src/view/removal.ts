import type { Id } from '@flowact/data';
import { readGraph } from '../contract.ts';
import { dropEdges, edgeHome, editMessages, targets, withInside, withParent, writeBoth, type GraphPart, type GraphPartContext } from './part.ts';

/** A delete about to be written, as `canRemove` is asked about it. */
export interface NodeRemoval<R> {
  /** Every node that would go, those inside a collapsed group or a container too. */
  readonly records: readonly R[];
}

/** Deleting nodes by key (`GraphOptions.removal`). */
export type GraphRemoval<R> = (graph: GraphPartContext<R>) => GraphPart & {
  remove(ids: readonly Id[]): void;
  /** Whether `remove` would delete them. */
  can(ids: readonly Id[]): boolean;
};

/**
 * Delete or Backspace deletes the focused node, or every selected one when it is one of them, with the edges that start
 * or end at it. Pass it as `GraphOptions.removal`. A collapsed group and an expanded container go with what they hold;
 * the children of any other node stay, without a parent. One undo step; nothing is deleted when a record it would change
 * is read only or `canRemove` answers false.
 */
export const graphRemoval = <R>(graph: GraphPartContext<R>): ReturnType<GraphRemoval<R>> => {
  const { store, fields, canRemove } = graph.options;
  const msgs = editMessages(graph);
  /** What goes with `ids`: nodes, edges, and the nodes left without a parent; the locked node in the way; and whether the app refuses. */
  const plan = (ids: readonly Id[]) => {
    const gone = withInside(graph, ids);
    const home = edgeHome(graph);
    const edges = home ? fields.edges!.read().filter((e) => gone.has(e.source) || gone.has(e.target)) : [];
    const left = [...readGraph(store, fields).parent].filter(([id, up]) => gone.has(up) && !gone.has(id)).map(([id]) => id);
    const locked = [...gone, ...left, ...edges.flatMap((e) => [e.source, e.target])].find((id) => !graph.editable(id));
    return { gone, home, edges, left, locked, refused: locked === undefined && canRemove?.({ records: [...gone].map((id) => store.get(id)!) }) === false };
  };
  const remove = (ids: readonly Id[]): void => {
    const { gone, home, edges, left, locked, refused } = plan(ids);
    if (locked !== undefined) return void graph.sayLocked(locked);
    const name = graph.namesOf([...gone]);
    if (refused) return graph.say(graph.messages.refused(undefined, name));
    // Focus goes to the nearest node that stays, from where the first one was.
    const { nodes } = graph.scene().layout;
    const from = nodes.get(ids[0]!)!;
    let next: Id | undefined;
    let least = Infinity;
    for (const [id, b] of nodes) {
      const d = Math.hypot(b.x + b.width / 2 - from.x - from.width / 2, b.y + b.height / 2 - from.y - from.height / 2);
      if (d >= least || gone.has(id)) continue;
      least = d;
      next = id;
    }
    const write = (): void =>
      writeBoth(
        graph,
        (d) => {
          for (const id of gone) d.remove(id);
          for (const id of left) d.update(id, (r) => withParent(graph, r, () => undefined));
        },
        edges.length ? (d) => dropEdges(home!, edges.map((e) => e.id), d) : undefined,
      );
    if (graph.write(write, name, msgs.removed(name, edges.length))) graph.settle(next);
  };
  return {
    help: msgs.removalHelp,
    remove,
    can(ids) {
      const { locked, refused } = plan(ids);
      return locked === undefined && !refused;
    },
    key(e, at) {
      if ((e.key !== 'Delete' && e.key !== 'Backspace') || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;
      // The focused node first: it is where focus starts from.
      const ids = targets(graph, at), on = graph.idOf(at);
      if (!ids.length) return false;
      remove(on === undefined ? ids : [on, ...ids.filter((id) => id !== on)]);
      return true;
    },
  };
};
