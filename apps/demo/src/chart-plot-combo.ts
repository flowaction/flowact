/**
 * Plot composition, vanilla: two plots, each with several kinds over one band x axis and one dataset.
 * - Amount and rate: bars of a monthly amount on the start y axis, a line of a monthly rate on an end y axis with its
 *   own scale and percent ticks.
 * - Value, amount, and average: candles of a daily value on the start y axis, bars of a daily amount on an end y axis
 *   whose max is three times the largest amount so the bars stay in the lower third, and a line of the three-day average
 *   of the candles' end on the candles' axis. The start axis min leaves the lower part to the bars. The bars come first
 *   in the series list so the candles and the line draw over them.
 * `?dir=rtl` mirrors both plots, so the start axes sit on the right. `window.dual` and `window.candles` are the plots and
 * `window.months` and `window.days` their rows, for the tests.
 */
import { bar, candlestick, createPlot, line } from '@flowact/chart';

const params = new URLSearchParams(location.search);
const root = document.getElementById('root') as HTMLElement;
if (params.get('dir') === 'rtl') root.dir = 'rtl';

const months = [
  { month: 'Jan', amount: 120, rate: 0.31 },
  { month: 'Feb', amount: 150, rate: 0.35 },
  { month: 'Mar', amount: 90, rate: 0.22 },
  { month: 'Apr', amount: 180, rate: 0.41 },
  { month: 'May', amount: 140, rate: 0.33 },
  { month: 'Jun', amount: 200, rate: 0.45 },
];

const ohlc: readonly (readonly [number, number, number, number, number])[] = [
  [42, 45, 41, 44, 1200],
  [44, 47, 43, 46, 1800],
  [46, 46.5, 40, 41, 3100],
  [41, 43, 38, 39, 2600],
  [39, 42, 37, 39, 1500],
  [39, 44, 39, 43, 2200],
  [43, 48, 42, 47.5, 3400],
  [47.5, 49, 44, 45, 2400],
  [45, 46, 43, 45.5, 1300],
  [45.5, 48, 45, 47, 1900],
];
const days = ohlc.map(([start, max, min, end, amount], i) => {
  const last = ohlc.slice(Math.max(0, i - 2), i + 1).map((d) => d[3]);
  const average = last.length < 3 ? null : Math.round((last.reduce((s, v) => s + v, 0) / 3) * 100) / 100;
  return { day: `Day ${i + 1}`, start, max, min, end, amount, average };
});
const most = Math.max(...days.map((d) => d.amount));
const percent = new Intl.NumberFormat('en-US', { style: 'percent' });

const host = (title: string): HTMLElement => {
  const section = document.createElement('section');
  const heading = document.createElement('h2');
  heading.textContent = title;
  const div = document.createElement('div');
  section.append(heading, div);
  root.append(section);
  return div;
};

performance.mark('fs:render-start');
const dual = createPlot(host('Amount and rate'), {
  label: 'Monthly amount and rate',
  dataset: months,
  x: [{ field: 'month', label: 'Month' }],
  y: [{ label: 'Amount' }, { id: 'rate', position: 'end', label: 'Rate', format: (v) => percent.format(Number(v)) }],
  series: [bar({ value: 'amount', label: 'Amount' }), line({ value: 'rate', label: 'Rate', y: 'rate', format: (v) => percent.format(v) })],
});
const candles = createPlot(host('Value, amount, and average'), {
  label: 'Daily value, amount, and average',
  dataset: days,
  x: [{ field: 'day', label: 'Day' }],
  y: [{ label: 'Value', min: 25 }, { id: 'amount', position: 'end', label: 'Amount', max: most * 3, domainLimit: 'strict' }],
  series: [
    bar({ value: 'amount', label: 'Amount', y: 'amount' }),
    candlestick({ start: 'start', max: 'max', min: 'min', end: 'end', label: 'Value' }),
    line({ value: 'average', label: 'Three-day average' }),
  ],
});
performance.mark('fs:first-render');
Object.assign(window, { dual, candles, months, days });
