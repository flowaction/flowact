/**
 * Plot legend, vanilla. The default page plots hours per week: Build and Test as bars, Plan and Actual as lines, with a
 * toggle legend, so pressing an item hides its series and the value axis refits to the rest. `?kind=pie` is a two-ring
 * donut whose category items hide a slice in both rings. `?kind=heatmap` colors cells with a continuous color map
 * (`&map=piecewise` with steps) and reports each legend press. `?position=` places the legend (`top`, `bottom`,
 * `start`, `end`), `?direction=` runs it as a `row` or `column`, `?hidden=` hides series ids and `series:index` points
 * at creation, `?toolbar` adds a Show all tool above the plot and legend, `?zoom` a zoom slider under the x axis, and
 * `?dir=rtl` mirrors the plot. `window.plot` is the plot and `window.events` the record of `onHiddenChange` and
 * `onLegendClick` calls.
 */
import { bar, createPlot, heatmap, line, pie, plotLegend, plotToolbar, plotZoom, type PlotItem, type PlotLegendOptions, type PlotOptions } from '@flowact/chart';

const query = new URLSearchParams(location.search);
const events: unknown[][] = [];

interface Week {
  readonly week: string;
  readonly build: number;
  readonly test: number;
  readonly plan: number;
  readonly actual: number;
}
const weeks: Week[] = [
  { week: 'Week 1', build: 120, test: 6, plan: 10, actual: 8 },
  { week: 'Week 2', build: 140, test: 10, plan: 12, actual: 13 },
  { week: 'Week 3', build: 110, test: 8, plan: 14, actual: 12 },
  { week: 'Week 4', build: 160, test: 14, plan: 16, actual: 18 },
];

interface Hours {
  readonly type: string;
  readonly now: number;
  readonly last: number;
}
const hours: Hours[] = [
  { type: 'Design', now: 12, last: 18 },
  { type: 'Build', now: 34, last: 30 },
  { type: 'Test', now: 16, last: 12 },
  { type: 'Review', now: 8, last: 6 },
];

interface Load {
  readonly team: string;
  readonly day: string;
  readonly load: number;
}
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const loads: Load[] = ['Design', 'Build', 'Test'].flatMap((team, t) => days.map((day, d) => ({ team, day, load: (t * 5 + d * 7) % 30 })));

/** `?hidden=a,b:1`: series `a`, and point 1 of series `b`. */
const hidden = (query.get('hidden') ?? '')
  .split(',')
  .filter(Boolean)
  .map((h): string | PlotItem => {
    const [series, index] = h.split(':');
    return index === undefined ? series! : { series: series!, index: Number(index) };
  });
const legend = plotLegend({
  toggle: true,
  ...(query.has('position') && { position: query.get('position') as NonNullable<PlotLegendOptions['position']> }),
  ...(query.has('direction') && { direction: query.get('direction') as NonNullable<PlotLegendOptions['direction']> }),
});

/** The options every page shares: the toggle legend, its place, and the hidden list at creation. */
const shared = { legend, hidden, onHiddenChange: (next: readonly (string | PlotItem)[]) => events.push(['hidden', next]) } satisfies Partial<PlotOptions<unknown>>;

const kinds: Record<string, (root: HTMLElement) => unknown> = {
  bar: (root) =>
    createPlot<Week>(root, {
      ...shared,
      label: 'Hours per week',
      dataset: weeks,
      x: [{ field: 'week', label: 'Week', ...(query.has('zoom') && { zoom: true }) }],
      ...(query.has('zoom') && { zoom: plotZoom() }),
      y: [{ label: 'Hours' }],
      ...(query.has('toolbar') && { toolbar: plotToolbar<Week>([{ label: 'Show all', run: (plot) => plot.setHidden([]) }]) }),
      series: [
        bar({ id: 'build', value: 'build', label: 'Build' }),
        bar({ id: 'test', value: 'test', label: 'Test' }),
        line({ id: 'plan', value: 'plan', label: 'Plan' }),
        line({ id: 'actual', value: 'actual', label: 'Actual' }),
      ],
    }),
  pie: (root) =>
    createPlot<Hours>(root, {
      ...shared,
      label: 'Hours by work type',
      dataset: hours,
      series: [
        pie({ id: 'last', category: 'type', value: 'last', label: 'Last sprint', innerRadius: '35%', outerRadius: '62%' }),
        pie({ id: 'now', category: 'type', value: 'now', label: 'This sprint', innerRadius: '66%', outerRadius: '100%' }),
      ],
    }),
  heatmap: (root) =>
    createPlot<Load>(root, {
      ...shared,
      label: 'Load per weekday',
      dataset: loads,
      x: [{ field: 'day', label: 'Day' }],
      y: [{ scale: 'band', field: 'team', label: 'Team' }],
      series: [
        heatmap({
          id: 'load',
          value: 'load',
          label: 'Load',
          colorMap:
            query.get('map') === 'piecewise'
              ? { type: 'piecewise', thresholds: [0, 10, 20, 30], colors: ['#dbeafe', '#60a5fa', '#1e3a8a'] }
              : { type: 'continuous', min: 0, max: 30, colors: ['#eff6ff', '#60a5fa', '#1e3a8a'] },
        }),
      ],
      onLegendClick: (item) => events.push(['legendClick', item]),
    }),
};

const root = document.getElementById('root') as HTMLElement;
if (query.get('dir') === 'rtl') root.dir = 'rtl';
// CSSOM, which a strict content security policy allows, unlike a style attribute.
root.style.setProperty('--fs-chart-height', '320px');
performance.mark('fs:render-start');
const plot = kinds[query.get('kind') ?? 'bar']!(root);
performance.mark('fs:first-render');
Object.assign(window, { plot, events });
