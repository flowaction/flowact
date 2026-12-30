/**
 * Scatter and bubble plot, vanilla. `?view=` picks the data:
 * - none: estimated against logged hours of 40 tasks in two teams, circles and diamonds.
 * - `bubble`: 12 projects by planned days and days late, sized by task count (area in proportion) and colored by how
 *   late they are.
 * - `dense`: `?points=` points (default 120,000) over two series with `renderer: plotCanvas()`. Up to 10,000 points
 *   in all each point is an svg circle, up to 100,000 one svg path per series, past that one canvas.
 *   `&bubbles` sizes them by a value, which goes to the canvas past 10,000.
 * `?dir=rtl` mirrors the plot. `window.plot` is the plot, `window.rows` its rows, and `window.scatter` the factory, for
 * the tests to call setters with.
 */
import { createPlot, plotCanvas, scatter, type PlotOptions } from '@flowact/chart';

const params = new URLSearchParams(location.search);
const view = params.get('view') ?? 'tasks';
const root = document.getElementById('root') as HTMLElement;
if (params.get('dir') === 'rtl') root.dir = 'rtl';

type Row = Record<string, string | number | null>;
// A fixed pseudo-random sequence, so every load draws the same points.
let seed = 7;
const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
const tasks: Row[] = Array.from({ length: 40 }, (_, i) => {
  const estimate = Math.round(2 + random() * 30);
  return { team: i % 2 ? 'Mobile' : 'Platform', estimate, logged: Math.round(estimate * (0.6 + random() * (i % 2 ? 1.1 : 0.7))) };
});
// One task has no logged hours yet: it draws no point.
tasks[5]!.logged = null;
const projects: Row[] = [
  ['Billing', 40, 3, 64], ['Search', 25, 0, 30], ['Onboarding', 60, 12, 120], ['Reports', 35, 6, 45], ['Mobile app', 90, 21, 210], ['Data export', 20, 1, 18],
  ['Permissions', 45, 9, 80], ['Notifications', 30, 2, 26], ['Audit log', 55, 15, 95], ['Calendar sync', 70, 4, 140], ['Imports', 50, 18, 60], ['Dashboard', 80, 7, 170],
].map(([name, planned, late, tasks]) => ({ name, planned, late, tasks }) as Row);
const total = Number(params.get('points') ?? 120_000);
const dense: Row[] = Array.from({ length: view === 'dense' ? total : 0 }, (_, i) => {
  const t = random() * 100;
  const team = i % 2;
  // Team 2 runs later and higher, so the two clouds part.
  return { team, t, hours: Math.round(((team ? 50 : 15) + 0.5 * t + 20 * Math.sin((t + team * 30) / 9) + (random() - 0.5) * 24) * 10) / 10, weight: Math.round(random() * 100) };
});
const of = (team: number) => (r: Row) => (r.team === team ? (r.hours as number) : null);

const views: Record<string, () => PlotOptions<Row>> = {
  tasks: () => ({
    label: 'Estimated and logged hours per task',
    dataset: tasks,
    x: [{ scale: 'linear', label: 'Estimate (h)' }],
    y: [{ label: 'Logged (h)' }],
    series: [
      scatter({ xValue: 'estimate', yValue: (r) => (r.team === 'Platform' ? (r.logged as number | null) : null), label: 'Platform' }),
      scatter({ xValue: 'estimate', yValue: (r) => (r.team === 'Mobile' ? (r.logged as number | null) : null), label: 'Mobile', marker: 'diamond', size: 10 }),
    ],
  }),
  bubble: () => ({
    label: 'Projects by plan and delay',
    dataset: projects,
    x: [{ scale: 'linear', label: 'Planned days', min: 0, max: 100 }],
    y: [{ label: 'Days late' }],
    series: [
      scatter({
        xValue: 'planned',
        yValue: 'late',
        z: 'tasks',
        colorValue: 'late',
        label: 'Projects',
        colorMap: { type: 'piecewise', thresholds: [-Infinity, 5, 14, Infinity], colors: ['#2f8a4b', '#d9822b', '#c23030'] },
        format: (v) => `${v} tasks`,
      }),
    ],
  }),
  dense: () => ({
    label: 'Hours by progress',
    dataset: dense,
    x: [{ scale: 'linear', label: 'Progress (%)' }],
    y: [{ label: 'Hours' }],
    series: [0, 1].map((team) => scatter({ xValue: 't', yValue: of(team), label: `Team ${team + 1}`, size: 3, ...(params.has('bubbles') && { z: 'weight', size: { min: 2, max: 10 } }) })),
    renderer: plotCanvas(),
  }),
};
const options = (views[view] ?? views.tasks!)();

performance.mark('fs:render-start');
const plot = createPlot(root, options);
performance.mark('fs:first-render');
Object.assign(window, { plot, rows: options.dataset, scatter });
