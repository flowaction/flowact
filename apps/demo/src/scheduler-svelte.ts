/** Scheduler demo, Svelte: the scheduler page's scenario through the Svelte wrapper. */
import { flushSync, mount, unmount } from 'svelte';
import App from './scheduler-svelte.svelte';
import { contentLog, editorLog, navLog, opens, selections, store, txLog, type SchedulerDemo } from './scheduler-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
// Effects, the scheduler's attachment among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

/** Applies a change now, as the React page's flushSync does. */
const now = (change: () => void): void => {
  change();
  flushSync();
};
const demo: SchedulerDemo = {
  show: (v, d) => now(() => app.show(v, d)),
  calendar: (same) => now(() => app.setCalendar(same)),
  filter: (text) => now(() => app.setFilter(text)),
  selection: (ids) => now(() => app.setSelection(ids)),
  collapsed: (rows) => now(() => app.setCollapsed(rows)),
  shout: () => now(app.shout),
  timeEditorMessages: (m) => now(() => app.setTimeEditorMessages(m)),
  messages: (m) => now(() => app.setMessages(m)),
  regroup: (unhide) => now(() => app.regroup(unhide)),
  toolbar: (on) => now(() => app.setToolbar(on)),
  bump: () => now(() => app.bump()),
  unmount: () => void unmount(app),
};
Object.defineProperty(window, 'scheduler', { get: app.engine, configurable: true });
Object.assign(window, { store, txLog, navLog, contentLog, editorLog, selections, opens, demo });
