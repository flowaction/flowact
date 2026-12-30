/** Chart demo, Svelte: the vanilla page's data and options through the Svelte wrapper. */
import { flushSync, mount, unmount } from 'svelte';
import App from './chart-svelte.svelte';
import { addPeriod, onData, onPeriods, ready, record, store, type ChartDemo } from './chart-setup.ts';

await ready;

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
// Effects, the chart's attachment among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

/** Applies a change now, as the React page's flushSync does. */
const now = (change: () => void): void => {
  change();
  flushSync();
};
onData((d) => now(() => app.show(d)));
onPeriods((p) => now(() => app.showPeriods(p)));
const demo: ChartDemo = { record, setZone: (z) => now(() => app.setZone(z)), addPeriod, unmount: () => void unmount(app) };
Object.defineProperty(window, 'chart', { get: app.engine, configurable: true });
Object.assign(window, { store, demo });
