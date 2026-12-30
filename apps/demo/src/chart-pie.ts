/**
 * Pie and donut plot, vanilla: hours by work type in two donut rings, last sprint inside and this sprint outside, with
 * a 2 degree pad, rounded corners, and share labels. Ops this sprint spans under the 10 degree label minimum, so it has
 * no label but keeps its table row; Review has no hours last sprint, so it has no inner slice and its row reads
 * "No value". `?dir=rtl` mirrors the plot. `window.plot` is the plot, `window.rows` its rows, and `window.rings` its
 * series options, for the tests to call setters on.
 */
import { createPlot, pie, type PieOptions } from '@flowact/chart';

interface Hours {
  readonly type: string;
  readonly now: number;
  readonly last: number | null;
}

const rows: Hours[] = [
  { type: 'Design', now: 12, last: 18 },
  { type: 'Build', now: 34, last: 30 },
  { type: 'Test', now: 16, last: 12 },
  { type: 'Review', now: 8, last: null },
  { type: 'Ops', now: 2, last: 4 },
];
const shared = { category: 'type', padAngle: 2, cornerRadius: 4, labels: 'percent' } as const;
const rings: PieOptions<Hours>[] = [
  { ...shared, value: 'last', label: 'Last sprint', innerRadius: '35%', outerRadius: '62%' },
  { ...shared, value: 'now', label: 'This sprint', innerRadius: '66%', outerRadius: '100%' },
];

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
// CSSOM, which a strict content security policy allows, unlike a style attribute.
root.style.setProperty('--fs-chart-height', '360px');
performance.mark('fs:render-start');
const plot = createPlot(root, { label: 'Hours by work type', dataset: rows, series: rings.map((r) => pie(r)) });
performance.mark('fs:first-render');
Object.assign(window, { plot, rows, rings, pie });
