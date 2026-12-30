/**
 * Plot canvas renderer, vanilla. The first plot draws hours logged per working day by three teams over 120 days: 360
 * bars, past the 300 its `plotCanvas({ rects: 300 })` allows, so its bars go on one canvas while the axes, legend,
 * keyboard cursor, and data table stay as they are. The other two draw the same five weeks, one in svg and one on a
 * canvas from the first bar (`rects: 0`), to compare. `?dir=rtl` mirrors them. `window.plots` holds the plots and
 * `window.days` and `window.weeks` their rows.
 */
import { bar, createPlot, plotCanvas } from '@flowact/chart';

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
const section = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

// A fixed pseudo-random sequence, so every load draws the same bars.
let seed = 11;
const hours = (base: number): number => base + ((seed = (seed * 16807) % 2147483647) % 9);
const days = Array.from({ length: 120 }, (_, i) => ({ day: `Day ${i + 1}`, design: hours(2), build: hours(10), test: hours(4) }));
const weeks = [
  { week: 'Week 1', design: 12, build: 30, test: 6 },
  { week: 'Week 2', design: 9, build: 34, test: 10 },
  { week: 'Week 3', design: 15, build: 28, test: null },
  { week: 'Week 4', design: 6, build: 38, test: 14 },
  { week: 'Week 5', design: 4, build: 25, test: 20 },
];
const teams = [bar({ value: 'design', label: 'Design' }), bar({ value: 'build', label: 'Build' }), bar({ value: 'test', label: 'Test' })];

performance.mark('fs:render-start');
const plots = {
  days: createPlot(section('days'), {
    label: 'Hours logged per working day',
    dataset: days,
    x: [{ field: 'day', label: 'Day' }],
    y: [{ label: 'Hours' }],
    series: teams,
    renderer: plotCanvas({ rects: 300 }),
  }),
  svg: createPlot(section('svg'), { label: 'Hours logged per week, svg', dataset: weeks, x: [{ field: 'week', label: 'Week' }], y: [{ label: 'Hours' }], series: teams }),
  canvas: createPlot(section('canvas'), {
    label: 'Hours logged per week, canvas',
    dataset: weeks,
    x: [{ field: 'week', label: 'Week' }],
    y: [{ label: 'Hours' }],
    series: teams,
    renderer: plotCanvas({ rects: 0 }),
  }),
};
performance.mark('fs:first-render');
Object.assign(window, { plots, days, weeks });
