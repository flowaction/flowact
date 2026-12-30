/**
 * Bar plots, vanilla. Default: hours logged per week by three teams, one bar series each on a shared band axis. Week 3
 * has no Test hours, so it draws no Test bar and its table cell reads "No value". `?view=` picks another plot:
 * `stacked` (hours over or under plan, stacked with the diverging offset, rounded outer ends, and the stack total past
 * each end), `horizontal` (the weekly hours on a band y axis with outside labels), `range` (phase start and end days on
 * a band y axis, first phase on top), `many` (10,000 days of two stacked series, drawn as px columns). `?dir=rtl` mirrors the plot.
 * `window.plot` is the plot and `window.weeks` or `window.rows` its rows, for the tests to call setters on.
 */
import { bar, createPlot, rangeBar, type PlotOptions } from '@flowact/chart';

interface Week {
  readonly week: string;
  readonly design: number;
  readonly build: number;
  readonly test: number | null;
}

const weeks: Week[] = [
  { week: 'Week 1', design: 12, build: 30, test: 6 },
  { week: 'Week 2', design: 9, build: 34, test: 10 },
  { week: 'Week 3', design: 15, build: 28, test: null },
  { week: 'Week 4', design: 6, build: 38, test: 14 },
  { week: 'Week 5', design: 4, build: 25, test: 20 },
];

/** Hours over (positive) or under (negative) plan. */
const variance: Week[] = [
  { week: 'Week 1', design: 3, build: 6, test: -2 },
  { week: 'Week 2', design: -4, build: 5, test: 2 },
  { week: 'Week 3', design: 2, build: -3, test: null },
  { week: 'Week 4', design: -1, build: -2, test: -3 },
  { week: 'Week 5', design: 5, build: 4, test: 1 },
];

/** Hours per team on a band y axis: Build in Week 4 reaches the axis end, so its outside label moves inside. */
const hours: Week[] = weeks.map((w) => (w.week === 'Week 4' ? { ...w, build: 40 } : w));

const phases = [
  { phase: 'Design', start: 0, end: 12 },
  { phase: 'Build', start: 10, end: 34 },
  { phase: 'Test', start: 28, end: 40 },
  { phase: 'Release', start: 40, end: 41 },
];

const many = Array.from({ length: 10_000 }, (_, i) => ({ day: i + 1, done: 20 + Math.round(15 * Math.sin(i / 40)), open: 10 + (i % 9) }));

const team = (value: 'design' | 'build' | 'test', label: string) => ({ value, label });
const VIEWS: Record<string, () => PlotOptions<unknown>> = {
  grouped: () => ({
    label: 'Hours logged per week',
    dataset: weeks,
    x: [{ field: 'week', label: 'Week' }],
    y: [{ label: 'Hours' }],
    series: [bar(team('design', 'Design')), bar(team('build', 'Build')), bar(team('test', 'Test'))],
  }),
  stacked: () => ({
    label: 'Hours over or under plan per week',
    dataset: variance,
    x: [{ field: 'week', label: 'Week' }],
    y: [{ label: 'Hours' }],
    series: [bar({ ...team('design', 'Design'), stack: 'team', radius: 3 }), bar({ ...team('build', 'Build'), stack: 'team', radius: 3, labels: 'total' }), bar({ ...team('test', 'Test'), stack: 'team', radius: 3 })],
  }),
  horizontal: () => ({
    label: 'Hours logged per week by team',
    dataset: hours,
    x: [{ scale: 'linear', label: 'Hours' }],
    y: [{ scale: 'band', field: 'week', label: 'Week', reverse: true }],
    series: [bar({ ...team('design', 'Design'), labels: 'value', labelPlacement: 'outside' }), bar({ ...team('build', 'Build'), labels: 'value', labelPlacement: 'outside' })],
  }),
  range: () => ({
    label: 'Phase days',
    dataset: phases,
    x: [{ scale: 'linear', label: 'Day', min: 0 }],
    y: [{ scale: 'band', field: 'phase', label: 'Phase', reverse: true }],
    series: [rangeBar({ start: 'start', end: 'end', label: 'Span', labels: 'value', labelPlacement: 'outside', minSize: 6 })],
  }),
  many: () => ({
    label: 'Daily items',
    dataset: many,
    x: [{ field: 'day', label: 'Day' }],
    y: [{ label: 'Items' }],
    series: [bar({ value: 'done', label: 'Done', stack: 'items' }), bar({ value: 'open', label: 'Open', stack: 'items' })],
  }),
};

const query = new URLSearchParams(location.search);
const view = query.get('view') ?? 'grouped';
const root = document.getElementById('root') as HTMLElement;
if (query.get('dir') === 'rtl') root.dir = 'rtl';
performance.mark('fs:render-start');
const options = (VIEWS[view] ?? VIEWS.grouped!)();
const plot = createPlot(root, options);
performance.mark('fs:first-render');
Object.assign(window, { plot, weeks, rows: options.dataset, bar, rangeBar });
