/** Graph view demo, React: the data of graph-setup.ts with React node components that read a context from above the view. */
import { Graph } from '@flowact/react';
import type { Graph as GraphEngine } from '@flowact/graph';
import { createContext, useContext, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { collapses, log, nodeText, opens, options, pertView, selections, store, views, type GraphDemo, type Node } from './graph-setup.ts';

const Parent = createContext('missing');

function NodeView({ node }: { node: Node }) {
  useEffect(() => {
    log.created++;
    return () => void log.destroyed++;
  }, []);
  return <div data-parent={useContext(Parent)}>{nodeText(node)}</div>;
}

performance.mark('fs:render-start');
let change: (props: Partial<typeof options>) => void = () => {};

function App() {
  const [props, set] = useState<Partial<typeof options>>({});
  change = (p) => flushSync(() => set((was) => ({ ...was, ...p })));
  return (
    <Parent.Provider value="parent">
      <Graph<Node> {...options} {...props} renderNode={(n) => <NodeView node={n} />} ref={(g: GraphEngine<Node> | null) => void (g && Object.assign(window, { graph: g }))} />
    </Parent.Provider>
  );
}

const root = createRoot(document.getElementById('app') as HTMLElement);
flushSync(() => root.render(<App />));
// Nodes commit in the portal flush the view's first draw queued, before this microtask.
queueMicrotask(() => performance.mark('fs:first-render'));

const demo: GraphDemo = { label: (label) => change({ label }), messages: (messages) => change({ messages }), locale: (locale) => change({ locale }), selection: (selection) => change({ selection }), set: change, unmount: () => root.unmount() };
Object.assign(window, { store, log, demo, selections, collapses, views, opens, pert: pertView });
