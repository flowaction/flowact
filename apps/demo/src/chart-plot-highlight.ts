/**
 * Plot highlight and fade, vanilla. Hours logged per week by three teams, drawn twice: as bars that light the hovered
 * series, fade the others, and shade the week, and as lines that outline the hovered point, fade the rest of its
 * series, and draw a line through the week. Each plot's `onHighlightChange` calls the other's `setHighlight`, so the two
 * follow each other; the series ids match, so an item names the same team and week in both. A radar of the same teams
 * highlights the hovered metric's spoke, and a bar plot on a canvas from the first bar (`rects: 0`) draws its outline
 * and band in svg around the canvas it does not paint again. `?dir=rtl` mirrors them. `window.plots` holds the plots
 * and `window.changes` each `onHighlightChange` call as `[plot, item]`.
 */
import { bar, createPlot, line, plotCanvas, plotHighlight, radar, type PlotItem } from '@flowact/chart';

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
const section = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

const weeks = [
  { week: 'Week 1', design: 12, build: 30, test: 6 },
  { week: 'Week 2', design: 9, build: 34, test: 10 },
  { week: 'Week 3', design: 15, build: 28, test: 8 },
  { week: 'Week 4', design: 6, build: 38, test: 14 },
  { week: 'Week 5', design: 4, build: 25, test: 20 },
];
const teams = [
  { id: 'design', label: 'Design' },
  { id: 'build', label: 'Build' },
  { id: 'test', label: 'Test' },
] as const;
const metrics = [
  { metric: 'Scope', design: 7, build: 9, test: 5 },
  { metric: 'Speed', design: 6, build: 8, test: 7 },
  { metric: 'Quality', design: 8, build: 6, test: 9 },
  { metric: 'Reuse', design: 5, build: 7, test: 4 },
  { metric: 'Docs', design: 9, build: 4, test: 6 },
];

const changes: [string, PlotItem | null][] = [];
const week = { x: [{ field: 'week' as const, label: 'Week' }], y: [{ label: 'Hours' }], dataset: weeks };

performance.mark('fs:render-start');
const plots = {
  bars: createPlot(section('bars'), {
    ...week,
    label: 'Hours logged per week, bars',
    series: teams.map((t) => bar({ ...t, value: t.id })),
    highlight: plotHighlight({ scope: 'series', fade: 'global', axis: 'band' }),
    onHighlightChange: (item) => {
      changes.push(['bars', item]);
      plots.lines.setHighlight(item);
    },
  }),
  lines: createPlot(section('lines'), {
    ...week,
    label: 'Hours logged per week, lines',
    series: teams.map((t) => line({ ...t, value: t.id })),
    highlight: plotHighlight({ scope: 'item', fade: 'series', axis: 'line' }),
    onHighlightChange: (item) => {
      changes.push(['lines', item]);
      plots.bars.setHighlight(item);
    },
  }),
  radar: createPlot(section('radar'), {
    label: 'Team ratings by metric',
    dataset: metrics,
    rotation: [{ field: 'metric', scale: 'point', label: 'Metric' }],
    radius: [{ position: 'none' }],
    series: teams.map((t) => radar({ ...t, value: t.id })),
    highlight: plotHighlight({ scope: 'series', fade: 'global', axis: 'line' }),
    onHighlightChange: (item) => changes.push(['radar', item]),
  }),
  canvas: createPlot(section('canvas'), {
    ...week,
    label: 'Hours logged per week, canvas',
    series: teams.map((t) => bar({ ...t, value: t.id })),
    renderer: plotCanvas({ rects: 0 }),
    highlight: plotHighlight({ axis: 'band' }),
    onHighlightChange: (item) => changes.push(['canvas', item]),
  }),
};
performance.mark('fs:first-render');
Object.assign(window, { plots, weeks, metrics, changes });
