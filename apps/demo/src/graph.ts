/** Graph view demo, vanilla: the data of graph-setup.ts, each node showing its title; with `?pert`, the PERT node template. */
import { createGraph, type NodeFactory } from '@flowact/graph';
import { collapses, log, nodeControls, nodeText, opens, options, pertView, selections, store, views, type GraphDemo, type Node } from './graph-setup.ts';

const root = document.getElementById('root') as HTMLElement;
/** What the `?node=controls` button heard, so a test sees its own press went through and the graph's did not. */
const probe: string[] = [];
const node: NodeFactory<Node> = (pertView?.node as NodeFactory<Node> | undefined) ?? ((el) => {
  log.created++;
  // `?node=controls`: the app's own control and field in the node, which keep their keys and their double click.
  // Without it the node is the bare text it has always been, so the other graph checks see the same DOM.
  let text: HTMLElement | undefined;
  if (nodeControls) {
    text = document.createElement('span');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'probe';
    button.textContent = 'Act';
    button.addEventListener('click', () => void probe.push('click'));
    button.addEventListener('dblclick', () => void probe.push('dblclick'));
    const field = document.createElement('input');
    field.className = 'probe';
    field.value = 'text';
    el.append(text, button, field);
  }
  return {
    update: (record) => void ((text ?? el).replaceChildren(nodeText(record))),
    destroy: () => void log.destroyed++,
  };
});
performance.mark('fs:render-start');
let graph = createGraph(root, { ...options, node });
void root.offsetHeight;
performance.mark('fs:first-render');
let given = {};
const remake = (change: object): void => {
  given = { ...given, ...change };
  graph.destroy();
  graph = createGraph(root, { ...options, ...given, node });
  Object.assign(window, { graph });
};
const demo: GraphDemo = {
  label: (label) => remake({ label }),
  messages: (messages) => remake({ messages }),
  locale: (locale) => remake({ locale }),
  selection: (ids) => graph.setSelection(ids),
  set: (p) => {
    if (p.collapsed) graph.setCollapsed(p.collapsed);
    if ('filter' in p) graph.setFilter(p.filter);
    if (p.view) graph.setView(p.view);
  },
  unmount: () => graph.destroy(),
};
Object.assign(window, { graph, store, log, demo, selections, collapses, views, opens, probe, pert: pertView });
