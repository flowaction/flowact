/**
 * Server-computed layout page. The graph starts on an empty store; one `load` transaction then brings the layout probe's
 * 1,000-task fixture with the coordinates a server computed in the position field. `window.txs` lists every store
 * transaction as its origin and record count, so a coordinate write by the view would show as a second entry.
 * `?unplaced` sends the same records without coordinates, the control case in which the view has to lay them out.
 * Each record is frozen before the load, so a view that wrote a coordinate in place would throw instead of moving both
 * the drawn box and the `window.sent` value the test compares it with. The coordinates leave room between rows and
 * columns for the lines the view routes around the boxes.
 */
import type { Relation } from '@flowact/data';
import { createStore } from '@flowact/data';
import { createGraph, listEdges } from '@flowact/graph';
import { fixture } from './graph-layered-data.ts';

interface Task {
  readonly id: number;
  readonly title: string;
  readonly x?: number;
  readonly y?: number;
  readonly after: Relation[];
}

const placed = !new URLSearchParams(location.search).has('unplaced');
const f = fixture({ seed: 1 });
const sent: Task[] = Array.from({ length: f.n }, (_, i) => ({
  id: i,
  title: `Task ${i}`,
  ...(placed ? { x: (i % 25) * 280, y: Math.floor(i / 25) * 240 + (i % 2) * 20 } : {}),
  after: [],
}));
for (const [source, target] of f.edges) sent[target]!.after.push({ source });

const store = createStore<Task>({ getId: (t) => t.id });
const txs: { origin: string; records: number }[] = [];
store.subscribe((tx) => txs.push({ origin: tx.origin, records: tx.changes.length }));
const graph = createGraph(document.getElementById('root') as HTMLElement, {
  store,
  fields: { id: (t) => t.id, edges: listEdges(store, (t) => t.id, 'after'), position: { x: 'x', y: 'y' } },
  label: 'Task network',
  node: (el) => ({ update: (t) => void (el.textContent = t.title), destroy() {} }),
});
store.transact((d) => sent.forEach((t) => d.add(Object.freeze(t))), { origin: 'load' });
Object.assign(window, { graph, store, sent, txs });
