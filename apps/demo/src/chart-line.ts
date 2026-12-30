/**
 * Line and area plot, vanilla. `?view=` picks the data:
 * - none: tasks opened, closed, and in review per week, one line each with its own curve. Week 4 has no Closed count,
 *   so the Closed line breaks there.
 * - `stack`: hours logged per week by three teams as stacked areas. `expand`: the same as shares of each week.
 * - `time`: remaining hours per day on a time axis, as an area.
 * - `dense`: `?points=` points (default 100,000) on a number x axis, drawn through px column sampling.
 * `?dir=rtl` mirrors the plot. `window.plot` is the plot, `window.rows` its rows, and `window.line` the factory, for the
 * tests to call setters with.
 */
import { createPlot, line, timeAxis, type LineOptions, type PlotOptions } from '@flowact/chart';
import { isoDate, keyField } from '@flowact/time';

const params = new URLSearchParams(location.search);
const view = params.get('view') ?? 'lines';
const root = document.getElementById('root') as HTMLElement;
if (params.get('dir') === 'rtl') root.dir = 'rtl';

type Row = Record<string, string | number | null>;
const weeks: Row[] = [
  { week: 'Week 1', opened: 12, closed: 4, review: 3, design: 12, build: 30, test: 6 },
  { week: 'Week 2', opened: 18, closed: 9, review: 5, design: 9, build: 34, test: 10 },
  { week: 'Week 3', opened: 9, closed: 14, review: 8, design: 15, build: 28, test: 0 },
  { week: 'Week 4', opened: 15, closed: null, review: 6, design: 6, build: 38, test: 14 },
  { week: 'Week 5', opened: 7, closed: 16, review: 4, design: 4, build: 25, test: 20 },
  { week: 'Week 6', opened: 11, closed: 10, review: 7, design: 8, build: 22, test: 18 },
];
const days: Row[] = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10'].map((on, i) => ({ on, remaining: [80, 72, 66, 51, 44, 30, 18][i]! }));
const points = Number(params.get('points') ?? 100_000);
const dense: Row[] = Array.from({ length: view === 'dense' ? points : 0 }, (_, i) => ({ t: i, load: Math.round(50 + 40 * Math.sin(i / 2000) + ((i * 7919) % 23)), base: Math.round(30 + 20 * Math.cos(i / 3000)) }));

const team = (stackOffset?: 'expand'): LineOptions<Row>[] =>
  (['design', 'build', 'test'] as const).map((k, i) => ({ value: k, label: ['Design', 'Build', 'Test'][i]!, area: true, curve: 'monotoneX', stack: 'hours', ...(i === 0 && stackOffset && { stackOffset }) }));

const views: Record<string, () => PlotOptions<Row>> = {
  lines: () => ({
    label: 'Tasks per week',
    dataset: weeks,
    x: [{ field: 'week', label: 'Week' }],
    y: [{ label: 'Tasks' }],
    series: [
      line({ value: 'opened', label: 'Opened', curve: 'monotoneX', labels: 'value' }),
      line({ value: 'closed', label: 'Closed' }),
      line({ value: 'review', label: 'In review', curve: 'stepAfter' }),
    ],
  }),
  stack: () => ({ label: 'Hours logged per week', dataset: weeks, x: [{ field: 'week', label: 'Week' }], y: [{ label: 'Hours' }], series: team().map((o) => line(o)) }),
  expand: () => ({ label: 'Share of hours per week', dataset: weeks, x: [{ field: 'week', label: 'Week' }], y: [{ label: 'Share', format: (v) => `${Math.round(Number(v) * 100)}%` }], series: team('expand').map((o) => line(o)) }),
  time: () => ({
    label: 'Remaining hours',
    dataset: days,
    x: [timeAxis({ time: keyField<Row>('on', isoDate), zone: 'UTC', label: 'Day' })],
    y: [{ label: 'Hours' }],
    series: [line({ value: 'remaining', label: 'Remaining', area: true, curve: 'linear' })],
  }),
  dense: () => ({
    label: 'Load per sample',
    dataset: dense,
    x: [{ scale: 'linear', field: 't', label: 'Sample' }],
    y: [{ label: 'Load' }],
    series: [line({ value: 'load', label: 'Load' }), line({ value: 'base', label: 'Base', area: true })],
  }),
};
const options = (views[view] ?? views.lines!)();

performance.mark('fs:render-start');
const plot = createPlot(root, options);
performance.mark('fs:first-render');
Object.assign(window, { plot, rows: options.dataset, line });
