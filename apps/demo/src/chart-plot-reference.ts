/**
 * Plot references and toolbar, vanilla: twelve months of orders as bars and returns as a line, with a target band, a
 * goal line, a release line at June, and a peak point. The toolbar's range buttons draw the last 3 or 6 months or all
 * twelve through `setDataset`, and its export button downloads the svg. `?dir=rtl` mirrors the plot. `window.plot` is
 * the plot, `window.months` the rows, and `window.referenceLine` the factory, for the tests.
 */
import { bar, createPlot, line, plotToolbar, referenceArea, referenceLine, referencePoint, type PlotTool } from '@flowact/chart';

interface Month {
  readonly month: string;
  readonly orders: number;
  readonly returns: number;
}
const months: readonly Month[] = [
  ['Jan', 42, 6],
  ['Feb', 48, 7],
  ['Mar', 55, 9],
  ['Apr', 51, 8],
  ['May', 63, 10],
  ['Jun', 72, 12],
  ['Jul', 88, 15],
  ['Aug', 81, 13],
  ['Sep', 69, 11],
  ['Oct', 74, 12],
  ['Nov', 79, 14],
  ['Dec', 92, 17],
].map(([month, orders, returns]) => ({ month: month as string, orders: orders as number, returns: returns as number }));

const range = (label: string, n: number): PlotTool<Month> => ({ label, run: (plot) => plot.setDataset(months.slice(-n)) });
// Until an output function draws the plot's scene, the svg as it is on screen.
const exportSvg: PlotTool<Month> = {
  label: 'Download SVG',
  run: () => {
    const svg = document.querySelector('.fs-plot svg')!;
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'orders.svg' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url));
  },
};

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
// At the plot's default 240px, the Peak point at the top of the Dec bar has no room for its label above and puts it on the bar.
root.style.setProperty('--fs-chart-height', '480px');
performance.mark('fs:render-start');
const plot = createPlot(root, {
  label: 'Orders in 2026',
  dataset: months,
  x: [{ field: 'month' }],
  series: [bar<Month>({ id: 'orders', value: 'orders', label: 'Orders' }), line<Month>({ id: 'returns', value: 'returns', label: 'Returns' })],
  references: [
    referenceArea({ y: [60, 80], label: 'Target band', labelAt: 'start' }),
    referenceLine({ y: 85, label: 'Goal', labelAt: 'start', dash: [4, 3] }),
    referenceLine({ x: 'Jun', label: 'Release', labelAt: 'start' }),
    referencePoint({ x: 'Dec', y: 92, label: 'Peak', labelAt: 'end' }),
  ],
  toolbar: plotToolbar([range('3 months', 3), range('6 months', 6), range('All', 12), exportSvg]),
});
performance.mark('fs:first-render');
Object.assign(window, { plot, months, referenceLine });
