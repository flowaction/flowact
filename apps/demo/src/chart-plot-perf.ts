/**
 * Plot performance, vanilla. `?kind=` picks one plot of the performance sizes (rows in
 * `chart-plot-perf-data.ts`): `scatter` 100,000 points in two series, `line` 100,000 points, `bar` 10,000 stacked bars of two
 * series, `heatmap` 10,000 cells, `treemap` 10,000 leaves, `sankey` 1,000 nodes and 5,000 links. Without it
 * the page draws `bar`. Rows are made before `fs:render-start`, and `fs:first-render` is marked after the first frame
 * that shows the plot, so the first render holds the plot's own work and the browser's style, layout, and paint of it.
 * The plot highlights (`plotHighlight()`), so hover times the pointer search; animation is off
 * and `?animation` passes `plotAnimation()`. `?canvas` draws the marks on a canvas
 * from the first one (`plotCanvas` with every limit 0), to compare.
 *
 * `window.perf` measures the rest in the page: `update()` is the ms of a `setDataset` of rows the same size to the next
 * frame, alternating two row sets; `hover()` times pointer moves over the plot.
 */
import { bar, createPlot, heatmap, line, plotAnimation, plotCanvas, plotHighlight, sankey, scatter, treemap, type PlotOptions } from '@flowact/chart';
import { DEFAULT_KIND, PERF_KINDS, perfRows, type PerfKind, type PerfRow } from './chart-plot-perf-data.ts';

const params = new URLSearchParams(location.search);
const asked = params.get('kind') as PerfKind | null;
const kind: PerfKind = asked && PERF_KINDS.includes(asked) ? asked : DEFAULT_KIND;
const root = document.getElementById('root') as HTMLElement;
root.style.setProperty('--fs-chart-height', '600px');

const team = (n: number) => (r: PerfRow) => (r.team === n ? (r.hours as number) : null);
const OPTIONS: Record<PerfKind, () => Omit<PlotOptions<PerfRow>, 'dataset'>> = {
  scatter: () => ({
    label: 'Hours by progress',
    x: [{ scale: 'linear', label: 'Progress (%)' }],
    y: [{ label: 'Hours' }],
    series: [0, 1].map((n) => scatter({ xValue: 't', yValue: team(n), label: `Team ${n + 1}`, size: 3 })),
  }),
  line: () => ({ label: 'Open items', x: [{ scale: 'linear', field: 't', label: 'Day' }], y: [{ label: 'Open' }], series: [line({ value: 'open', label: 'Open' })] }),
  bar: () => ({
    label: 'Items per day',
    x: [{ field: 'day', label: 'Day' }],
    y: [{ label: 'Items' }],
    series: [bar({ value: 'done', label: 'Done', stack: 'items' }), bar({ value: 'open', label: 'Open', stack: 'items' })],
  }),
  heatmap: () => ({
    label: 'Hours per team and day',
    x: [{ field: 'day', label: 'Day' }],
    y: [{ scale: 'band', field: 'team', label: 'Team' }],
    series: [heatmap({ value: 'hours', label: 'Hours' })],
  }),
  treemap: () => ({ label: 'Hours by group and task', series: [treemap({ node: 'id', parent: 'parent', value: 'hours', category: 'name', label: 'Hours', padding: [3, 1] })] }),
  sankey: () => ({ label: 'Hours between stages', series: [sankey({ source: 'from', target: 'to', value: 'hours', label: 'Hours', labels: false })] }),
};

const rows = [perfRows(kind, 0), perfRows(kind, 1)] as const;
const frame = (): Promise<void> =>
  new Promise((done) =>
    requestAnimationFrame(() => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => done();
      channel.port2.postMessage(0);
    }),
  );

performance.mark('fs:render-start');
let lit = 0;
const plot = createPlot(root, {
  ...OPTIONS[kind](),
  highlight: plotHighlight(),
  onHighlightChange: (item) => void (item && lit++),
  dataset: rows[0],
  ...(params.has('animation') && { animation: plotAnimation() }),
  ...(params.has('canvas') && { renderer: plotCanvas({ points: 0, sizedPoints: 0, rects: 0 }) }),
});
await frame();
performance.mark('fs:first-render');

let shown = 0;
const perf = {
  kind,
  /** `changed`: the last 200 marks' markup differs after the update, so it drew new rows. */
  async update(): Promise<{ ms: number; changed: boolean }> {
    const marks = (): string => [...root.querySelectorAll('svg.fs-chart-svg :is(rect, path, circle)')].slice(-200).map((e) => e.outerHTML).join('');
    const before = marks();
    shown = 1 - shown;
    const start = performance.now();
    plot.setDataset(rows[shown]!);
    await frame();
    const ms = performance.now() - start;
    return { ms, changed: marks() !== before };
  },
  /**
   * Pointer moves over a 40 x 20 grid of the plot area, each dispatched on the plot's svg and timed to its handler's
   * end: the first builds the hit index, each finds the point there and paints its highlight.
   * `lit` counts the moves that highlighted a point.
   */
  hover(): { first: number; moveMedian: number; moveMax: number; lit: number; positions: number } {
    const svg = root.querySelector('svg.fs-chart-svg') as SVGSVGElement;
    const box = svg.getBoundingClientRect();
    const { x, y, width, height } = plot.layout()!.area;
    const times: number[] = [];
    lit = 0;
    for (let i = 0; i < 40; i++)
      for (let j = 0; j < 20; j++) {
        const [clientX, clientY] = [box.left + x + ((i + 0.5) * width) / 40, box.top + y + ((j + 0.5) * height) / 20];
        const t = performance.now();
        svg.dispatchEvent(new PointerEvent('pointermove', { clientX, clientY, bubbles: true }));
        times.push(performance.now() - t);
      }
    svg.dispatchEvent(new PointerEvent('pointerleave'));
    const first = times.shift()!;
    times.sort((a, b) => a - b);
    return { first, moveMedian: times[times.length >> 1]!, moveMax: times.at(-1)!, lit, positions: times.length + 1 };
  },
};
Object.assign(window, { plot, rows, perf });
