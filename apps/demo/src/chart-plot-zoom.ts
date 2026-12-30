/**
 * Plot zoom, pan, and brush, vanilla. `?view=` picks the plot:
 * - none: tasks closed per month over two years as bars, on a band x axis that zooms and brushes, with toolbar zoom
 *   buttons that call `setZoom`.
 * - `number`: load per sample on a number x axis that zooms with `filter: 'discard'`, so the y axis fits the samples in
 *   view; the y axis zooms too. No axis brushes, so a drag over the plot pans.
 * - `time`: remaining hours per day on a time axis that zooms and brushes on its tick cells.
 * - `log`: requests per response time over six decades on a log x axis that zooms in its drawn space; `&scale=symlog`
 *   or `&scale=sqrt` draws the axis on that scale.
 * - `sync`: two plots of the months, each zoom change of one set on the other through `onZoomChange` and `setZoom`.
 * `?dir=rtl` mirrors the page. `window.plot` is the (first) plot, `window.zooms` and `window.brushes` record each
 * `onZoomChange` and `onBrush` call, and `window.other` is the second plot of `sync`.
 */
import { bar, createPlot, line, plotHighlight, plotToolbar, plotZoom, timeAxis, type Plot, type PlotOptions, type PlotRange } from '@flowact/chart';
import { isoDate, keyField } from '@flowact/time';

const params = new URLSearchParams(location.search);
const view = params.get('view') ?? 'band';
const root = document.getElementById('root') as HTMLElement;
if (params.get('dir') === 'rtl') root.dir = 'rtl';

type Row = Record<string, string | number>;
const months: Row[] = Array.from({ length: 24 }, (_, i) => ({ month: `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, closed: 20 + ((i * 37) % 29) }));
const samples: Row[] = Array.from({ length: 2_000 }, (_, i) => ({ t: i, load: Math.round(50 + 40 * Math.sin(i / 150) + ((i * 7919) % 13) + (i > 1_500 ? 120 : 0)) }));
const latency: Row[] = Array.from({ length: 301 }, (_, i) => ({ ms: 10 ** (i / 50), requests: Math.round(400 * Math.exp(-(((i - 120) / 60) ** 2))) }));
const days: Row[] = Array.from({ length: 28 }, (_, i) => ({ on: new Date(Date.UTC(2026, 1, 2 + i)).toISOString().slice(0, 10), remaining: 280 - i * 10 + ((i * 13) % 7) }));

const zooms: (readonly PlotRange[])[] = [];
const brushes: (PlotRange | null)[] = [];
const record = { onZoomChange: (z: readonly PlotRange[]) => zooms.push(z), onBrush: (r: PlotRange | null) => brushes.push(r) };

const monthly = (label: string): PlotOptions<Row> => ({
  label,
  dataset: months,
  x: [{ field: 'month', label: 'Month', zoom: true, brush: true }],
  y: [{ label: 'Tasks' }],
  series: [bar({ value: 'closed', label: 'Closed' })],
  zoom: plotZoom(),
});
// Toolbar zoom buttons: the view comes from onZoomChange and the buttons' own setZoom calls, in whole months.
const whole: PlotRange = { axis: 'x', from: 0, to: months.length };
let shown = whole;
const zoomBy = (p: Plot<Row>, factor: number): void => {
  const width = Math.min(months.length, Math.max(1, Math.round((shown.to - shown.from) * factor)));
  const from = Math.min(Math.max(0, Math.round((shown.from + shown.to - width) / 2)), months.length - width);
  shown = { axis: 'x', from, to: from + width };
  p.setZoom(width === months.length ? [] : [shown]);
};
const views: Record<string, () => PlotOptions<Row>> = {
  band: () => ({
    ...monthly('Tasks closed per month'),
    ...record,
    // Fades the other months under the pointer, so a test can check the highlight reaches bars inside the zoom clip.
    highlight: plotHighlight({ fade: 'global' }),
    onZoomChange: (z) => (zooms.push(z), (shown = z.find((r) => r.axis === 'x') ?? whole)),
    toolbar: plotToolbar([
      { label: 'Zoom in', icon: 'zoom-in', run: (p) => zoomBy(p, 0.5) },
      { label: 'Zoom out', icon: 'zoom-out', run: (p) => zoomBy(p, 2) },
      { label: 'Reset zoom', icon: 'reset', run: (p) => zoomBy(p, Infinity) },
    ]),
  }),
  number: () => ({
    label: 'Load per sample',
    dataset: samples,
    x: [{ scale: 'linear', field: 't', label: 'Sample', domainLimit: 'strict', zoom: { filter: 'discard', min: 20 } }],
    y: [{ label: 'Load', zoom: true }],
    series: [line({ value: 'load', label: 'Load' })],
    zoom: plotZoom(),
    ...record,
  }),
  log: () => ({
    label: 'Requests per response time',
    dataset: latency,
    x: [{ scale: (params.get('scale') ?? 'log') as 'log' | 'symlog' | 'sqrt', field: 'ms', label: 'Response time (ms)', zoom: true }],
    y: [{ label: 'Requests' }],
    series: [line({ value: 'requests', label: 'Requests' })],
    zoom: plotZoom(),
    ...record,
  }),
  time: () => ({
    label: 'Remaining hours',
    dataset: days,
    x: [timeAxis({ time: keyField<Row>('on', isoDate), zone: 'UTC', label: 'Day', zoom: true, brush: true })],
    y: [{ label: 'Hours' }],
    series: [line({ value: 'remaining', label: 'Remaining', area: true })],
    zoom: plotZoom(),
    ...record,
  }),
};

performance.mark('fs:render-start');
let plot: Plot<Row>;
let other: Plot<Row> | undefined;
if (view === 'sync') {
  const [top, bottom] = [document.createElement('div'), document.createElement('div')];
  root.append(top, bottom);
  // Each plot's zoom change sets the other's zoom: setZoom calls no onZoomChange, so the two do not loop.
  plot = createPlot(top, { ...monthly('Tasks closed per month'), onZoomChange: (z) => (zooms.push(z), other!.setZoom(z)) });
  other = createPlot(bottom, { ...monthly('Tasks closed per month, linked'), onZoomChange: (z) => plot.setZoom(z) });
} else plot = createPlot(root, (views[view] ?? views.band!)());
performance.mark('fs:first-render');
Object.assign(window, { plot, other, zooms, brushes });
