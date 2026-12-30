/** Grid to chart, Svelte: the grid's selection callbacks set the chart's `data` prop. */
import { flushSync, mount } from 'svelte';
import App from './grid-chart-svelte.svelte';
import { store } from './grid-chart-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
// Effects, the grid's and the chart's attachments among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

Object.defineProperty(window, 'grid', { get: app.gridEngine, configurable: true });
Object.defineProperty(window, 'chart', { get: app.chartEngine, configurable: true });
Object.assign(window, { store });
