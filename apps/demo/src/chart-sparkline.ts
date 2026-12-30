/**
 * Sparkline forms, vanilla: a table with a row per sparkline. Number arrays at index positions as a line, a filled area
 * and bars (negative values below 0, and 600 values that draw a bar per px column), and time points as a line and as
 * bars. `?dir=rtl` runs every sparkline from right to left. `window.sparks` holds each row's input and options.
 */
import { sparkline, type SparklineOptions, type SparkPoint } from '@flowact/chart';

interface Spark {
  readonly name: string;
  readonly input: readonly number[] | readonly SparkPoint[];
  readonly options: SparklineOptions;
}

const DAY_MS = 86_400_000;
const START = Date.UTC(2026, 0, 5);
const sales = [12, 15, 9, 22, 18, 25, 30, 27, 21, 33];
const sparks: Spark[] = [
  { name: 'Weekly sales, line', input: sales, options: {} },
  { name: 'Weekly sales, area', input: sales, options: { area: true } },
  { name: 'Weekly sales, bar', input: sales, options: { shape: 'bar' } },
  { name: 'Daily change, bar', input: [3, -2, 5, -4, 1, 0, 6, -1], options: { shape: 'bar' } },
  { name: 'Hourly load, 600 bars', input: Array.from({ length: 600 }, (_, i) => ((i * 37) % 23) - 5), options: { shape: 'bar', width: 120 } },
  { name: 'Estimate history, line', input: [8, 13, 13, 5, 8].map((value, i) => ({ at: START + [0, 1, 6, 7, 20][i]! * DAY_MS, value })), options: { area: true } },
  { name: 'Estimate history, bar', input: [8, 13, 13, 5, 8].map((value, i) => ({ at: START + [0, 1, 6, 7, 20][i]! * DAY_MS, value })), options: { shape: 'bar' } },
];

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
performance.mark('fs:render-start');
const table = document.createElement('table');
table.createCaption().textContent = 'Sparkline forms';
// In the page first: `sparkline` reads the cell's computed direction.
root.append(table);
for (const { name, input, options } of sparks) {
  const row = table.insertRow();
  const th = document.createElement('th');
  th.scope = 'row';
  th.textContent = name;
  row.append(th);
  const cell = row.insertCell();
  if (typeof input[0] === 'number') sparkline(cell, input as readonly number[], options);
  else sparkline(cell, input as readonly SparkPoint[], options);
}
performance.mark('fs:first-render');
Object.assign(window, { sparks });
