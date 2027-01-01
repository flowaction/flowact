/**
 * Plots that share a cursor, vanilla. `sold` and `price` share months on a band and a point axis, `hours` has them on a
 * band y axis, `day` and `third` share days on a time axis, one with a row every day and one with a row every third.
 * `?dir=rtl` mirrors them. `window.plots` holds the plots, `window.cursor` the cursor of the months.
 */
import { bar, createPlot, line, plotCursor, plotTooltip, timeAxis } from '@flowact/chart';
import { isoDate, keyField } from '@flowact/time';

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
root.style.setProperty('--fs-chart-height', '200px');
const section = (id: string): HTMLElement => Object.assign(root.appendChild(document.createElement('section')), { id });

const months = [
  { month: 'January', sold: 40, price: 12, hours: 30 }, { month: 'February', sold: 62, price: 10, hours: 42 }, { month: 'March', sold: 35, price: 15, hours: 28 }, { month: 'April', sold: 58, price: 11, hours: 39 },
];
interface Day {
  readonly on: string;
  readonly value: number;
}
const days: Day[] = Array.from({ length: 13 }, (_, i) => ({ on: `2026-05-${String(i + 1).padStart(2, '0')}`, value: 10 + ((i * 7) % 11) }));
const byDay = () => [timeAxis({ time: keyField<Day>('on', isoDate), zone: 'UTC' })];
const [cursor, daily] = [plotCursor(), plotCursor()];

performance.mark('fs:render-start');
const plots = {
  sold: createPlot(section('sold'), { label: 'Sold', dataset: months, x: [{ field: 'month' }], series: [bar({ value: 'sold', label: 'Sold' })], tooltip: plotTooltip(), cursor }),
  price: createPlot(section('price'), { label: 'Price', dataset: months, x: [{ field: 'month', scale: 'point' }], series: [line({ value: 'price', label: 'Price' })], tooltip: plotTooltip(), cursor }),
  hours: createPlot(section('hours'), { label: 'Hours', dataset: months, x: [{ scale: 'linear' }], y: [{ scale: 'band', field: 'month' }], series: [bar({ value: 'hours', label: 'Hours' })], cursor }),
  day: createPlot(section('day'), { label: 'Each day', locale: 'en-US', dataset: days, x: byDay(), series: [line({ value: 'value', label: 'Visits' })], tooltip: plotTooltip(), cursor: daily }),
  third: createPlot(section('third'), { label: 'Every third day', locale: 'en-US', dataset: days.filter((_, i) => i % 3 === 0), x: byDay(), series: [line({ value: 'value', label: 'Checks' })], tooltip: plotTooltip(), cursor: daily }),
};
performance.mark('fs:first-render');
Object.assign(window, { plots, cursor });
