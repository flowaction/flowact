/**
 * PERT performance page: the PERT network of the Gantt pages' first 1,000 tasks (`makeTasks`). The tasks are
 * built before `fs:render-start`; `pert()` and `createGraph` run after it, so the measured first render holds the
 * schedule pass, `readGraph`, the `layered` layout of 1,000 nodes and the drawing of the nodes the view keeps mounted
 * (100 ms). `window.expected()` lays the same graph out again, the way the view does,
 * so a test can check the drawn nodes and paths against it.
 */
import { createStore } from '@flowact/data';
import { createGraph, layered, pert, readGraph } from '@flowact/graph';
import { calendar, calendars, fields, makeTasks, type Task } from './gantt-scenario.ts';

const root = document.getElementById('root') as HTMLElement;
const store = createStore<Task>({ getId: (t) => t.id, records: makeTasks(1_000) });

performance.mark('fs:render-start');
const view = pert(store, fields, { id: (t) => t.id, zone: 'UTC', calendar, calendars });
const graph = createGraph(root, { ...view.options, node: view.node, label: 'Task dependency network, 1,000 tasks' });
void root.offsetHeight;
performance.mark('fs:first-render');

/** The layout the view drew: `layered` on the same nodes (PERT node size) and edges, in the same order. */
function expected() {
  const read = readGraph(store, view.options.fields);
  const size = view.options.nodeSize!;
  const layout = layered({ nodes: read.nodes.map((id) => ({ id, ...size })), edges: read.edges });
  return { nodes: [...layout.nodes], edges: [...layout.edges].map(([, p]) => p.points), size };
}

Object.assign(window, { graph, store, pert: view, expected });
