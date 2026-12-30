/** Grid range mode, Svelte: the vanilla range page's server and options through the Svelte wrapper. */
import { flushSync, mount } from 'svelte';
import App from './grid-range-svelte.svelte';
import { connection, server, store, type GridRangeDemo } from './grid-range-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
// Effects, the grid's attachment among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

const demo: GridRangeDemo = {
  support: (next) => {
    app.setSupport(next);
    flushSync();
  },
};
Object.defineProperty(window, 'grid', { get: app.engine, configurable: true });
Object.assign(window, { store, connection, server, demo });
