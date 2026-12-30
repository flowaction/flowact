/** Timeline view demo, Svelte: the vanilla page's tasks and options through the Svelte wrapper. */
import { flushSync, mount, unmount } from 'svelte';
import App from './timeline-view-svelte.svelte';
import { changes, opens, periods, persons, selections, server, store, type TimelineViewDemo } from './timeline-view-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
// Effects, the view's attachment among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

/** Applies a change now, as the React page's flushSync does. */
const now = (change: () => void): void => {
  change();
  flushSync();
};
const demo: TimelineViewDemo = {
  show: (p, d) => now(() => app.show(p, d)),
  allDay: (same) => now(() => app.allDay(same)),
  filter: (text) => now(() => app.setFilter(text)),
  selection: (ids) => now(() => app.setSelection(ids)),
  label: () => now(app.relabel),
  toolbar: (on) => now(() => app.setToolbar(on)),
  bump: () => now(app.renew),
  unmount: () => void unmount(app),
};
Object.defineProperty(window, 'timeline', { get: app.engine, configurable: true });
Object.assign(window, { store, persons, periods, changes, selections, opens, server, demo });
