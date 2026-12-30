/** Pivot with its settings panel, Svelte: the pivot pages' options through the Svelte wrapper. */
import { flushSync, mount } from 'svelte';
import App from './grid-pivot-panel-svelte.svelte';
import { store, type GridPivotPanelDemo } from './grid-pivot-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('app') as HTMLElement });
// Effects, the grid's and the panel's attachments among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

const demo: GridPivotPanelDemo = { current: app.current };
Object.defineProperty(window, 'grid', { get: app.engine, configurable: true });
Object.assign(window, { store, demo });
