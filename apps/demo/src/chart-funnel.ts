/**
 * Funnel and pyramid plot, vanilla: work items at each stage of a release, a linear funnel with a 4 px gap, rounded
 * corners, and value labels inside. `?dir=rtl` mirrors the plot. `window.plot` is the plot, `window.rows` its rows,
 * `window.funnel` the factory and `window.options` the page's funnel options, for the tests to call setters with.
 */
import { createPlot, funnel, type FunnelOptions } from '@flowact/chart';

interface Stage {
  readonly stage: string;
  readonly items: number;
}

const rows: Stage[] = [
  { stage: 'Proposed', items: 120 },
  { stage: 'Planned', items: 84 },
  { stage: 'Started', items: 51 },
  { stage: 'Reviewed', items: 30 },
  { stage: 'Released', items: 18 },
];
const options: FunnelOptions<Stage> = { category: 'stage', value: 'items', label: 'Work items', gap: 4, cornerRadius: 4 };

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
// CSSOM, which a strict content security policy allows, unlike a style attribute.
root.style.setProperty('--fs-chart-height', '360px');
performance.mark('fs:render-start');
const plot = createPlot(root, { label: 'Release 3.2 pipeline', dataset: rows, series: [funnel(options)] });
performance.mark('fs:first-render');
Object.assign(window, { plot, rows, funnel, options });
