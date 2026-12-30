/** The filter tree panel, Svelte: the range pages' options through the Svelte wrapper. */
import { flushSync, mount } from 'svelte';
import App from './grid-filter-panel-svelte.svelte';
import { server, store, type GridFilterPanelDemo } from './grid-range-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('app') as HTMLElement });
// Effects, the grid's and the panel's attachments among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

const demo: GridFilterPanelDemo = {
  current: app.current,
  set(next) {
    app.set(next);
    flushSync();
  },
};
Object.defineProperty(window, 'grid', { get: app.engine, configurable: true });
Object.assign(window, { store, server, demo });
