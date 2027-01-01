/** Bullet, waterfall, sunburst, box and range area plots, vanilla. `?dir=rtl` mirrors them. `window.plots` holds the plots. */
import { boxPlot, bullet, createPlot, line, rangeArea, sunburst, waterfall } from '@flowact/chart';

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
root.style.setProperty('--fs-chart-height', '260px');
const section = (id: string): HTMLElement => Object.assign(root.appendChild(document.createElement('section')), { id });

performance.mark('fs:render-start');
const plots = {
  bullet: createPlot(section('bullet'), {
    label: 'Goals of the shop',
    dataset: [{ goal: 'Orders', now: 86, plan: 80, low: 40, fair: 70, good: 100 }, { goal: 'On time', now: 71, plan: 95, low: 60, fair: 85, good: 100 }],
    x: [{ scale: 'linear' }],
    y: [{ scale: 'band', field: 'goal', reverse: true }],
    series: [bullet({ value: 'now', target: 'plan', label: 'Now', ranges: [{ to: 'low', label: 'Low' }, { to: 'fair', label: 'Fair' }, { to: 'good', label: 'Good' }] })],
  }),
  waterfall: createPlot(section('waterfall'), {
    label: 'From last month to this one',
    dataset: [{ step: 'Last month', euros: 820 }, { step: 'Rent', euros: -300 }, { step: 'Refund', euros: 90 }, { step: 'This month', all: true }],
    x: [{ field: 'step' }],
    series: [waterfall({ value: 'euros', total: 'all', label: 'Balance', labels: 'value' })],
  }),
  sunburst: createPlot(section('sunburst'), {
    label: 'Hours by phase and task',
    dataset: [{ id: 'Build' }, { id: 'API', in: 'Build', hours: 48 }, { id: 'UI', in: 'Build', hours: 32 }, { id: 'Test' }, { id: 'Unit', in: 'Test', hours: 20 }],
    series: [sunburst({ node: 'id', parent: 'in', value: 'hours', label: 'Hours', innerRadius: '20%' })],
  }),
  boxPlot: createPlot(section('boxPlot'), {
    label: 'Days to close a request',
    dataset: [1, 2, 3, 4, 5, 20].map((days) => ({ team: 'North', days })).concat([2, 4, 6].map((days) => ({ team: 'South', days }))),
    x: [{ field: 'team' }],
    series: [boxPlot({ values: 'days', label: 'Days' })],
  }),
  rangeArea: createPlot(section('rangeArea'), {
    label: 'Temperature in May',
    dataset: [{ day: 'May 1', mean: 12, low: 7, high: 16 }, { day: 'May 2', mean: 9, low: 11, high: -2 }, { day: 'May 3', mean: 10, low: 6, high: 15 }],
    x: [{ field: 'day', scale: 'point' }],
    series: [rangeArea({ low: 'low', high: 'high', label: 'Night to day' }), line({ value: 'mean', label: 'Mean' })],
  }),
};
performance.mark('fs:first-render');
Object.assign(window, { plots });
