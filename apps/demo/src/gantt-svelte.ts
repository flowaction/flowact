/** Gantt demo, Svelte: the Gantt page's scenario with Days cells from a snippet whose component reads a value set in context above the Gantt. */
import { flushSync, mount, unmount } from 'svelte';
import App from './gantt-svelte.svelte';
import { columnStates, levelButtons, liveLog, log, opens, previews, scheduler, selections, store, zooms, type GanttDemo } from './gantt-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
// Effects, the Gantt's attachment among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

const engine = app.engine;
document.getElementById('zoom-in')!.addEventListener('click', () => engine()?.zoomIn());
document.getElementById('zoom-out')!.addEventListener('click', () => engine()?.zoomOut());

/** Applies a change now, as the React page's flushSync does. */
const now = (change: () => void): void => {
  change();
  flushSync();
};
const demo: GanttDemo = {
  zoom: (name) => now(() => app.setZoom(name)),
  columnState: (s) => now(() => app.setColumnState(s)),
  selection: (ids) => now(() => app.setSelection(ids)),
  markers: (m) => now(() => app.setMarkers(m)),
  statusDate: (at) => now(() => app.setStatusDate(at)),
  layers: (l) => now(() => app.setLayers(l)),
  alternative: (a) => now(() => app.setAlternative(a)),
  baselines: (b) => now(() => app.setBaselines(b)),
  collapsed: (rows) => now(() => app.setCollapsed(rows)),
  calendars: (c) => now(() => app.setCalendars(c)),
  columns: (n) => now(() => app.setColumns(n)),
  timeEditorMessages: (m) => now(() => app.setTimeEditorMessages(m)),
  messages: (m) => now(() => app.setMessages(m)),
  critical: (on) => now(() => app.setCritical(on)),
  hideNonWorking: (on) => now(() => app.setHideNonWorking(on)),
  barColor: (c) => now(() => app.setBarColor(c)),
  readOnly: (ids) => now(() => app.setReadOnly(ids)),
  bump: () => now(() => app.bump()),
  unmount: () => void unmount(app),
};
levelButtons(demo.alternative);
Object.defineProperty(window, 'gantt', { get: engine, configurable: true });
Object.assign(window, { store, scheduler, previews, log, liveLog, columnStates, zooms, selections, opens, demo });
