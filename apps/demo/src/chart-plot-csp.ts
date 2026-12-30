/**
 * Plots under a strict content security policy: the page's meta policy is
 * `default-src 'self'; style-src 'self'; script-src 'self'`, so an inline `<style>`, a `style` attribute, and `eval` are
 * blocked. It draws every kind, a plot on a canvas, reference lines, a toolbar, zoom sliders and a brush, and the first
 * draw's animation, and highlights a point of each. `window.plots` holds them by name.
 */
import {
  bar,
  candlestick,
  createPlot,
  funnel,
  gauge,
  heatmap,
  line,
  pie,
  plotAnimation,
  plotCanvas,
  plotHighlight,
  plotToolbar,
  plotZoom,
  radar,
  radialBar,
  radialLine,
  rangeBar,
  referenceLine,
  sankey,
  scatter,
  treemap,
  type Plot,
  type PlotOptions,
} from '@flowact/chart';

type Row = Record<string, string | number | null>;
const root = document.getElementById('root') as HTMLElement;
const weeks: Row[] = [
  { week: 'W1', design: 12, build: 30, test: 6, open: 40, high: 46, low: 35, close: 44, from: 2, to: 9 },
  { week: 'W2', design: 9, build: 34, test: 10, open: 44, high: 50, low: 41, close: 42, from: 4, to: 12 },
  { week: 'W3', design: 15, build: 28, test: 12, open: 42, high: 45, low: 33, close: 36, from: 1, to: 7 },
  { week: 'W4', design: 6, build: 38, test: 14, open: 36, high: 48, low: 34, close: 47, from: 5, to: 15 },
];
const cells: Row[] = ['Design', 'Build'].flatMap((team, t) => ['Mon', 'Tue', 'Wed'].map((day, d) => ({ team, day, hours: 2 + t * 5 + d })));
const tree: Row[] = [
  { id: 'a', parent: null, name: 'Build', hours: null },
  { id: 'a1', parent: 'a', name: 'API', hours: 48 },
  { id: 'a2', parent: 'a', name: 'UI', hours: 36 },
  { id: 'b', parent: null, name: 'Test', hours: null },
  { id: 'b1', parent: 'b', name: 'E2E', hours: 16 },
];
const flows: Row[] = [
  { from: 'Atlas', to: 'Build', hours: 40 },
  { from: 'Atlas', to: 'Test', hours: 10 },
  { from: 'Build', to: 'Features', hours: 30 },
  { from: 'Build', to: 'Fixes', hours: 10 },
];
const stages: Row[] = [
  { stage: 'Open', items: 120 },
  { stage: 'In review', items: 70 },
  { stage: 'Done', items: 40 },
];
const team = ['design', 'build', 'test'] as const;
const axes = { dataset: weeks, x: [{ field: 'week', label: 'Week' }], y: [{ label: 'Hours' }] };

const OPTIONS: Record<string, PlotOptions<Row>> = {
  bar: {
    ...axes,
    x: [{ field: 'week', label: 'Week', zoom: true, brush: true }],
    zoom: plotZoom(),
    label: 'Hours per week',
    series: team.map((k) => bar({ value: k, label: k, stack: 'hours' })),
    references: [referenceLine({ y: 40, label: 'Plan' })],
    toolbar: plotToolbar([{ label: 'Clear', run: (p) => p.setHighlight(null) }]),
  },
  canvas: { ...axes, label: 'Hours per week on a canvas', series: team.map((k) => bar({ value: k, label: k })), renderer: plotCanvas({ rects: 0 }) },
  rangeBar: { ...axes, label: 'Span per week', series: [rangeBar({ start: 'from', end: 'to', label: 'Span' })] },
  line: { ...axes, label: 'Hours per week as lines', series: team.map((k) => line({ value: k, label: k, area: k === 'build' })) },
  scatter: { dataset: weeks, label: 'Design against build', x: [{ scale: 'linear', label: 'Design' }], y: [{ label: 'Build' }], series: [scatter({ xValue: 'design', yValue: 'build', label: 'Weeks' })] },
  candlestick: { ...axes, label: 'Price per week', series: [candlestick({ start: 'open', max: 'high', min: 'low', end: 'close', label: 'Price' })] },
  heatmap: { dataset: cells, label: 'Hours per team and day', x: [{ field: 'day' }], y: [{ scale: 'band', field: 'team' }], series: [heatmap({ value: 'hours', label: 'Hours', labels: true })] },
  pie: { dataset: stages, label: 'Items by stage', series: [pie({ category: 'stage', value: 'items', label: 'Items' })] },
  funnel: { dataset: stages, label: 'Items through the stages', series: [funnel({ category: 'stage', value: 'items', label: 'Items' })] },
  gauge: { label: 'Sprint done', series: [gauge({ value: 64, label: 'Done' })] },
  radar: { dataset: weeks, label: 'Hours per week, radar', series: team.map((k) => radar({ value: k, label: k })) },
  radialBar: { dataset: weeks, label: 'Hours per week, radial bars', series: [radialBar({ value: 'build', label: 'Build' })] },
  radialLine: { dataset: weeks, label: 'Hours per week, radial line', series: [radialLine({ value: 'build', label: 'Build', closed: true })] },
  treemap: { dataset: tree, label: 'Hours by task', series: [treemap({ node: 'id', parent: 'parent', value: 'hours', category: 'name', label: 'Hours' })] },
  sankey: { dataset: flows, label: 'Hours by project and work', series: [sankey({ source: 'from', target: 'to', value: 'hours', label: 'Hours' })] },
};

performance.mark('fs:render-start');
const plots: Record<string, Plot<Row>> = {};
for (const [name, options] of Object.entries(OPTIONS)) {
  const section = document.createElement('section');
  section.id = name;
  section.setAttribute('aria-label', name);
  root.append(section);
  plots[name] = createPlot(section, { ...options, highlight: plotHighlight(), animation: plotAnimation() });
}
performance.mark('fs:first-render');
Object.assign(window, { plots });
