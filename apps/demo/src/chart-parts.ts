/** Bullet, waterfall, sunburst, box, range area, error bar, trend line and histogram plots, vanilla. `?dir=rtl` mirrors them. `window.plots` holds the plots. */
import { bar, boxPlot, bullet, createPlot, errorBars, histogram, line, plotTooltip, rangeArea, sunburst, trendLine, waterfall } from '@flowact/chart';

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
  errorBars: createPlot(section('errorBars'), {
    label: 'Seconds to open a page',
    dataset: [{ page: 'Home', mean: 1.2, spread: 0.3, last: 1, least: 0.8 }, { page: 'Search', mean: 2.5, spread: -0.5, last: 2, least: 1.5, most: 3 }, { page: 'Help', mean: 0.9, last: 1.1 }],
    x: [{ field: 'page' }],
    series: [bar({ value: 'mean', label: 'Now', error: errorBars({ margin: 'spread' }) }), line({ value: 'last', label: 'Before', error: errorBars({ low: 'least', high: 'most' }) })],
    tooltip: plotTooltip(),
  }),
  trendLine: createPlot(section('trendLine'), {
    label: 'Orders per month',
    dataset: [{ month: 'January', orders: 10 }, { month: 'February', orders: 16 }, { month: 'March', orders: 13 }, { month: 'April' }, { month: 'May', orders: 21 }, { month: 'June', orders: 30 }],
    x: [{ field: 'month' }],
    series: [bar({ value: 'orders', label: 'Orders' }), trendLine({ value: 'orders', label: 'Trend' }), trendLine({ value: 'orders', label: 'Three-month average', window: 3, connectNulls: true })],
  }),
  histogram: createPlot(section('histogram'), {
    label: 'Order values',
    dataset: [4, 12, 18, 23, 25, 26, 27, 31, 34, 38, 39, 42, 47, 55, 71].map((euros) => ({ euros })),
    x: [{ scale: 'linear', label: 'Euros' }],
    y: [{ label: 'Orders' }],
    series: [histogram({ value: 'euros', label: 'Orders', binWidth: 10, labels: 'value' })],
    tooltip: plotTooltip(),
  }),
};
performance.mark('fs:first-render');
Object.assign(window, { plots });
