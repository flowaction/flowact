import { historyKey, type Store, type Transaction } from '@flowact/data';
import { edgeHome, editMessages, type GraphPart, type GraphPartContext } from './part.ts';

/** Undo and redo by key (`GraphOptions.history`). */
export type GraphHistory<R> = (graph: GraphPartContext<R>) => GraphPart & { step(write: () => void): void };

type Stores = Store<unknown>[];

/**
 * Ctrl/Cmd+Z undoes the newest step of the graph's store, Ctrl/Cmd+Shift+Z and Ctrl/Cmd+Y redo it, as in the Grid, the
 * Gantt and the Kanban. Pass it as `GraphOptions.history`. With edges in a store of their own (`storeEdges`) the two
 * stores go back together, in the order of the edits. A graph with `readOnly: true` leaves the keys alone.
 */
export const graphHistory = <R>(graph: GraphPartContext<R>): ReturnType<GraphHistory<R>> => {
  const msgs = editMessages(graph);
  const own = graph.options.store as unknown as Store<unknown>;
  const other = edgeHome(graph)?.store;
  const stores = other && other !== own ? [own, other] : [own];
  /** With two stores: the stores each edit wrote, oldest first, and the edits taken back. */
  let done: Stores[] = [];
  let undone: Stores[] = [];
  /** The stores the running `step` wrote. */
  let open: Stores | null = null;
  let replaying = false;
  /** Follows an undo or a redo the app called on one store. */
  const shift = (from: Stores[], to: Stores[], s: Store<unknown>): void => {
    for (let i = from.length - 1; i >= 0; i--) {
      if (!from[i]!.includes(s)) continue;
      const rest = from[i]!.filter((x) => x !== s);
      from.splice(i, 1, ...(rest.length ? [rest] : []));
      break;
    }
    to.push([s]);
  };
  const heard = (s: Store<unknown>) => (tx: Transaction<unknown>): void => {
    if (replaying || tx.origin === 'load') return;
    if (tx.origin === 'user') {
      undone = [];
      if (open) open.push(s);
      else done.push([s]);
    } else if (!open) tx.origin === 'undo' ? shift(done, undone, s) : shift(undone, done, s);
  };
  const stops = stores.length > 1 ? stores.map((s) => s.subscribe(heard(s))) : [];
  const replay = (kind: 'undo' | 'redo'): boolean => {
    const [from, to] = kind === 'undo' ? [done, undone] : [undone, done];
    for (let step = from.pop(); step; step = from.pop()) {
      const went: Stores = [];
      replaying = true;
      try {
        for (const s of step) if (s[kind]()) went.push(s);
      } finally {
        replaying = false;
      }
      if (!went.length) continue;
      to.push(went.reverse());
      return true;
    }
    // One store keeps its own order; of two, steps older than this graph go node store first.
    return (kind === 'undo' || stores.length === 1) && stores.some((s) => s[kind]() !== null);
  };
  return {
    help: msgs.historyHelp,
    key(e) {
      const kind = historyKey(e);
      if (!kind || graph.options.readOnly === true) return false;
      if (replay(kind)) graph.say(msgs.history(kind));
      return true;
    },
    step(write) {
      open = [];
      try {
        write();
        if (stores.length > 1 && open.length) done.push([...new Set(open)].reverse());
      } finally {
        open = null;
      }
    },
    destroy: () => stops.forEach((stop) => stop()),
  };
};
