/** Kanban demo, Svelte: the board of `kanban-scenario.ts` through the Svelte wrapper. */
import { flushSync, mount, unmount } from 'svelte';
import App from './kanban-svelte.svelte';
import { boardOptions, editorLog, events, log, opens, selections, type KanbanDemo } from './kanban-scenario.ts';

const options = boardOptions();
performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('app') as HTMLElement, props: { options } });
// Effects, the board's attachment among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

/** Applies a change now, as the React page's flushSync does. */
const now = (change: () => void): void => {
  change();
  flushSync();
};
const demo: KanbanDemo = {
  filter: (t) => now(() => app.setText(t)),
  columns: (c) => now(() => app.setColumns(c)),
  lanes: (l) => now(() => app.setLanes(l)),
  cardHeight: (px) => now(() => app.setCardHeight(px)),
  messages: (m) => now(() => app.setMessages(m)),
  sort: (k) => now(() => app.setSort(k ?? undefined)),
  selection: (ids) => now(() => app.setSelection(ids)),
  collapsed: (next) => now(() => app.setCollapsed(next)),
  time: (t) => now(() => app.setTime(t)),
  unmount: () => void unmount(app),
};
Object.defineProperty(window, 'kanban', { get: app.engine, configurable: true });
Object.assign(window, { store: options.store, log, editorLog, demo, events, selections, opens, columns: options.columns, lanes: options.lanes });
