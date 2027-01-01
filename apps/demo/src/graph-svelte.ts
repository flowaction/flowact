/** Graph view demo, Svelte: the data of graph-setup.ts through the Svelte wrapper. */
import { flushSync, mount, unmount } from 'svelte';
import App from './graph-svelte.svelte';
import { collapses, log, opens, pertView, selections, store, views, type GraphDemo } from './graph-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('app') as HTMLElement });
// Effects, the view's attachment among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

const change = (p: Parameters<typeof app.change>[0]): void => {
  app.change(p);
  flushSync();
};
const demo: GraphDemo = {
  label: (label) => change({ label }),
  messages: (messages) => change({ messages }),
  locale: (locale) => change({ locale }),
  selection: (selection) => change({ selection }),
  set: change,
  unmount: () => void unmount(app),
};
Object.defineProperty(window, 'graph', { get: app.engine, configurable: true });
Object.assign(window, { store, log, demo, selections, collapses, views, opens, pert: pertView });
