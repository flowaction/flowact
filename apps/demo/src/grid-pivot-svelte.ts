/** Pivot, Svelte: the pivot pages' options through the Svelte wrapper, with `pivot` as a prop. */
import { flushSync, mount } from 'svelte';
import App from './grid-pivot-svelte.svelte';
import { store, type GridPivotDemo } from './grid-pivot-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
// Effects, the grid's attachment among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

const demo: GridPivotDemo = {
  pivot: (next) => {
    app.setPivot(next);
    flushSync();
  },
};
Object.defineProperty(window, 'grid', { get: app.engine, configurable: true });
Object.assign(window, { store, demo });
