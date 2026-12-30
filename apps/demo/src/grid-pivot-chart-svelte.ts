/** Pivot to chart, Svelte: the grid's `onRowsChange`, and a call after each grid the page makes, set the chart's `data` prop. */
import { flushSync, mount } from 'svelte';
import App from './grid-pivot-chart-svelte.svelte';
import { store, type PivotChartDemo } from './grid-pivot-chart-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
// Effects, the grid's and the chart's attachments among them, run in the first flush.
flushSync();
app.update();
flushSync();
performance.mark('fs:first-render');

const demo: PivotChartDemo = { pivot: (next) => app.setPivot(next) };
Object.defineProperty(window, 'grid', { get: app.gridEngine, configurable: true });
Object.defineProperty(window, 'chart', { get: app.chartEngine, configurable: true });
Object.assign(window, { store, demo });
