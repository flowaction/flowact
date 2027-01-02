/** The column panel, Svelte. */
import { flushSync, mount } from 'svelte';
import App from './grid-column-panel-svelte.svelte';
import { store, type GridColumnPanelDemo } from './grid-column-panel-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('app') as HTMLElement });
// Effects, the grid's and the panel's attachments among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

const demo: GridColumnPanelDemo = {
  current: app.current,
  set(next) {
    app.set(next);
    flushSync();
  },
};
Object.defineProperty(window, 'grid', { get: app.engine, configurable: true });
Object.assign(window, { store, demo });
