/** Plot, Svelte: the plot pages' options through the Svelte wrapper. */
import { flushSync, mount, unmount } from 'svelte';
import App from './chart-plot-svelte.svelte';
import { brushes, highlights, next, overlays, plotEvents, tipLog, tooltipItems, twin, zooms, type PlotDemo } from './chart-plot-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
// Effects, the plot's attachment among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

/** Applies a change now, as the React page's flushSync does. */
const now = (change: () => void): void => {
  change();
  flushSync();
};
const demo: PlotDemo = {
  dataset: () => now(() => app.set({ dataset: next.dataset })),
  series: () => now(() => app.set({ series: next.series })),
  x: () => now(() => app.set({ x: next.x })),
  y: () => now(() => app.set({ y: next.y })),
  rotation: () => now(() => app.set({ rotation: next.rotation })),
  radius: () => now(() => app.set({ radius: next.radius })),
  tooltipItem: () => now(() => app.set({ tooltipItem: next.tooltipItem })),
  cursor: () => now(() => app.set({ cursor: next.cursor })),
  drilled: () => now(() => app.set({ drilled: next.drilled })),
  loading: () => now(() => app.set({ loading: true })),
  hidden: () => now(() => app.set({ hidden: next.hidden })),
  zoomed: () => now(() => app.set({ zoomed: next.zoomed })),
  highlighted: () => now(() => app.set({ highlighted: next.highlighted })),
  references: () => now(() => app.set({ references: next.references })),
  animation: () => now(() => app.set({ animation: undefined })),
  twin: (on) => now(() => app.set(twin[on ? 'on' : 'off'])),
  label: (label) => now(() => app.set({ label })),
  unmount: () => void unmount(app),
};
Object.defineProperty(window, 'plot', { get: app.engine, configurable: true });
Object.assign(window, { demo, overlays, tooltipItems, tipLog, highlights, zooms, brushes, plotEvents });
