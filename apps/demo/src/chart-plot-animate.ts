/**
 * Plot animation, vanilla. Hours logged per week as bars with the planned hours as a line, and the hours by work type
 * as a donut. "Next data" draws the next of three datasets: bars, line marks, and slices move from where they were.
 * "Add a week" adds a category: the bars narrow and the new week's shapes fade in. `?animation=off` leaves out
 * `animation: plotAnimation()`; a user who prefers reduced motion gets the same. `?dir=rtl` mirrors the plots.
 * `window.motion` is the plots' `plotAnimation()` value, `window.plots` holds the plots, `window.data` the datasets, and `window.next` and `window.add` the two buttons' actions.
 */
import { bar, createPlot, line, pie, plotAnimation } from '@flowact/chart';

const data = [
  [
    { week: 'Week 1', logged: 32, planned: 30, type: 'Design', hours: 12 },
    { week: 'Week 2', logged: 41, planned: 36, type: 'Build', hours: 34 },
    { week: 'Week 3', logged: 28, planned: 36, type: 'Test', hours: 16 },
    { week: 'Week 4', logged: 45, planned: 40, type: 'Review', hours: 8 },
  ],
  [
    { week: 'Week 1', logged: 22, planned: 30, type: 'Design', hours: 18 },
    { week: 'Week 2', logged: 38, planned: 36, type: 'Build', hours: 28 },
    { week: 'Week 3', logged: 40, planned: 36, type: 'Test', hours: 12 },
    { week: 'Week 4', logged: 30, planned: 40, type: 'Review', hours: 10 },
  ],
  [
    { week: 'Week 1', logged: 36, planned: 30, type: 'Design', hours: 10 },
    { week: 'Week 2', logged: 26, planned: 36, type: 'Build', hours: 31 },
    { week: 'Week 3', logged: 34, planned: 36, type: 'Test', hours: 19 },
    { week: 'Week 4', logged: 42, planned: 40, type: 'Review', hours: 9 },
  ],
];

const query = new URLSearchParams(location.search);
const root = document.getElementById('root') as HTMLElement;
if (query.get('dir') === 'rtl') root.dir = 'rtl';
const motion = plotAnimation();
const animated = query.get('animation') === 'off' ? {} : { animation: motion };
const section = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

let at = 0;
let rows = data[0]!;
performance.mark('fs:render-start');
const plots = {
  weeks: createPlot(section('weeks'), {
    label: 'Hours logged per week',
    dataset: rows,
    x: [{ field: 'week', label: 'Week' }],
    y: [{ label: 'Hours' }],
    series: [bar({ value: 'logged', label: 'Logged' }), line({ value: 'planned', label: 'Planned' })],
    ...animated,
  }),
  types: createPlot(section('types'), { label: 'Hours by work type', dataset: rows, series: [pie({ category: 'type', value: 'hours', label: 'Hours', innerRadius: '50%' })], ...animated }),
};
performance.mark('fs:first-render');

const show = (next: typeof rows): void => {
  rows = next;
  plots.weeks.setDataset(rows);
  plots.types.setDataset(rows);
};
const next = (): void => show([...data[(at = (at + 1) % data.length)]!, ...rows.slice(4)]);
const add = (): void => show([...rows, { week: `Week ${rows.length + 1}`, logged: 20 + rows.length * 3, planned: 40, type: `Other ${rows.length - 3}`, hours: 4 }]);
section('next').addEventListener('click', next);
section('add').addEventListener('click', add);
Object.assign(window, { motion, plots, data, next, add });
