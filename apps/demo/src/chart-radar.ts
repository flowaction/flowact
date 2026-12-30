/**
 * Radar plot, vanilla: six delivery metrics for two quarters, each metric on its own range (its row's `max`), filled,
 * with each metric's range values written at the radius ticks along its spoke and a polygon grid. Quarter 2 has no
 * Releases value, so its polygon skips that metric and its table cell reads "No value". `?dir=rtl` mirrors the plot.
 * `window.plot` is the plot, `window.rows` its rows, and `window.quarters` its series options, for the tests.
 */
import { createPlot, radar, type RadarOptions } from '@flowact/chart';

interface Metric {
  readonly metric: string;
  readonly q1: number;
  readonly q2: number | null;
  readonly max: number;
}

const rows: Metric[] = [
  { metric: 'On-time tasks', q1: 82, q2: 91, max: 100 },
  { metric: 'Throughput', q1: 24, q2: 31, max: 40 },
  { metric: 'Utilization', q1: 68, q2: 74, max: 100 },
  { metric: 'Estimate accuracy', q1: 0.72, q2: 0.85, max: 1 },
  { metric: 'Releases', q1: 5, q2: null, max: 8 },
  { metric: 'Test coverage', q1: 61, q2: 70, max: 100 },
];
const quarters: RadarOptions<Metric>[] = [
  { value: 'q1', label: 'Quarter 1', max: 'max', fill: true, ticks: true },
  { value: 'q2', label: 'Quarter 2', max: 'max', fill: true },
];

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
// CSSOM, which a strict content security policy allows, unlike a style attribute.
root.style.setProperty('--fs-chart-height', '420px');
performance.mark('fs:render-start');
const plot = createPlot(root, {
  label: 'Delivery metrics by quarter',
  dataset: rows,
  rotation: [{ field: 'metric', scale: 'point', label: 'Metric' }],
  radius: [{ grid: 'polygon', tickCount: 4, position: 'none' }],
  series: quarters.map((q) => radar(q)),
});
performance.mark('fs:first-render');
Object.assign(window, { plot, rows, quarters, radar });
