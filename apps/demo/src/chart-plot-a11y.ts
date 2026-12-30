/**
 * The keyboard and the names of points. `bars`: three teams over 30 days, for ArrowUp and ArrowDown at the
 * same day, PageUp and PageDown, and Ctrl+Home and Ctrl+End. `scatter`: two series with different x values, for
 * ArrowDown to the point nearest in x. `pie` and `funnel`: highlight and tooltip, for one item after a point is hidden.
 * `treemap` and `heatmap`: `window.reordered` holds rows that reorder their nodes and cells. `?dir=rtl` mirrors them.
 * `window.plots` holds the plots and `window.changes` each highlight and tooltip item change as `[plot, kind, item]`.
 */
import { bar, createPlot, funnel, heatmap, pie, plotHighlight, plotTooltip, scatter, treemap, type PlotItem } from '@flowact/chart';

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
const section = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

const days = Array.from({ length: 30 }, (_, i) => ({ day: `Day ${i + 1}`, design: 4 + ((i * 7) % 9), build: 10 + ((i * 5) % 13), test: i % 4 === 3 ? null : 2 + ((i * 3) % 7) }));
const teams = [
  { id: 'design', label: 'Design' },
  { id: 'build', label: 'Build' },
  { id: 'test', label: 'Test' },
] as const;
const tasks = [
  { a: 2, b: 30, c: 10, d: 24 },
  { a: 9, b: 12, c: 4, d: 8 },
  { a: 15, b: 40, c: 30, d: 33 },
  { a: 21, b: 18, c: 3, d: 41 },
];
const stages = [
  { stage: 'Visit', people: 900 },
  { stage: 'Sign up', people: 420 },
  { stage: 'Trial', people: 260 },
  { stage: 'Buy', people: 90 },
];
const nodes = [
  { id: 'build', name: 'Build' },
  { id: 'api', up: 'build', hours: 30, name: 'API' },
  { id: 'ui', up: 'build', hours: 20, name: 'UI' },
  { id: 'test', name: 'Test' },
  { id: 'unit', up: 'test', hours: 18, name: 'Unit' },
  { id: 'e2e', up: 'test', hours: 12, name: 'E2E' },
];
const cells = ['Mon', 'Tue', 'Wed'].flatMap((day, d) => ['9', '10'].map((hour, h) => ({ day, hour, load: 10 * (d + 1) + h })));
const reordered = {
  treemap: nodes.map((n) => (n.id === 'e2e' ? { ...n, hours: 25 } : n)),
  heatmap: [...cells].reverse(),
};

const changes: [string, 'highlight' | 'tooltip', PlotItem | null][] = [];
const watch = (name: string) => ({
  highlight: plotHighlight(),
  tooltip: plotTooltip({ trigger: 'item' }),
  onHighlightChange: (item: PlotItem | null) => changes.push([name, 'highlight', item]),
  onTooltipItemChange: (item: PlotItem | null) => changes.push([name, 'tooltip', item]),
});

performance.mark('fs:render-start');
const plots = {
  bars: createPlot(section('bars'), {
    label: 'Hours logged per day',
    dataset: days,
    x: [{ field: 'day', label: 'Day' }],
    y: [{ label: 'Hours' }],
    series: teams.map((t) => bar({ ...t, value: t.id })),
  }),
  scatter: createPlot(section('scatter'), {
    label: 'Estimated and logged hours',
    dataset: tasks,
    x: [{ scale: 'linear', label: 'Estimated' }],
    y: [{ label: 'Logged' }],
    series: [scatter({ id: 'early', label: 'Early', xValue: 'a', yValue: 'b' }), scatter({ id: 'late', label: 'Late', xValue: 'c', yValue: 'd' })],
  }),
  pie: createPlot(section('pie'), { label: 'People by stage, pie', dataset: stages, series: [pie({ id: 'people', label: 'People', category: 'stage', value: 'people' })], ...watch('pie') }),
  funnel: createPlot(section('funnel'), { label: 'People by stage, funnel', dataset: stages, series: [funnel({ id: 'people', label: 'People', category: 'stage', value: 'people' })], ...watch('funnel') }),
  treemap: createPlot(section('treemap'), { label: 'Hours by area', dataset: nodes, series: [treemap({ id: 'hours', label: 'Hours', node: 'id', parent: 'up', value: 'hours', category: 'name' })] }),
  heatmap: createPlot(section('heatmap'), {
    label: 'Load per hour',
    dataset: cells,
    x: [{ field: 'day', label: 'Day' }],
    y: [{ scale: 'band', field: 'hour', label: 'Hour' }],
    series: [heatmap({ id: 'load', label: 'Load', value: 'load', labels: true })],
  }),
};
performance.mark('fs:first-render');
Object.assign(window, { plots, changes, reordered, days, tasks, stages });
