/**
 * Candlestick plot, vanilla: ten trading days of one price. The fixture keeps market names (open, high, low, close) and
 * maps them to the series' start, max, min, and end; the messages rename the table heads to match. Day 4 is a holiday
 * with no values, so it draws no candle and its table cells read "No value"; day 6 opens and closes at the same price.
 * `?n=<count>` draws that many generated days instead, `?dir=rtl` mirrors the plot. `window.plot` is the plot,
 * `window.days` its rows, and `window.candlestick` the factory, for the tests.
 */
import { candlestick, createPlot } from '@flowact/chart';

interface Day {
  readonly day: string;
  readonly open: number | null;
  readonly high: number;
  readonly low: number;
  readonly close: number;
}

const params = new URLSearchParams(location.search);
const n = Number(params.get('n') ?? 0);
const generated = (count: number): Day[] =>
  Array.from({ length: count }, (_, i) => {
    const open = 100 + 20 * Math.sin(i / 40) + (i % 7);
    const close = open + (i % 3 === 0 ? -3 : 2);
    return { day: `Day ${i + 1}`, open, high: Math.max(open, close) + 1 + (i % 5), low: Math.min(open, close) - 1 - (i % 4), close };
  });
const days: Day[] = n > 0 ? generated(n) : [
  { day: 'Day 1', open: 42, high: 45, low: 41, close: 44 },
  { day: 'Day 2', open: 44, high: 47, low: 43, close: 46 },
  { day: 'Day 3', open: 46, high: 46.5, low: 40, close: 41 },
  { day: 'Day 4', open: null, high: 41, low: 41, close: 41 },
  { day: 'Day 5', open: 41, high: 43, low: 38, close: 39 },
  { day: 'Day 6', open: 39, high: 42, low: 37, close: 39 },
  { day: 'Day 7', open: 39, high: 44, low: 39, close: 43 },
  { day: 'Day 8', open: 43, high: 48, low: 42, close: 47.5 },
  { day: 'Day 9', open: 47.5, high: 49, low: 44, close: 45 },
  { day: 'Day 10', open: 45, high: 46, low: 43, close: 45.5 },
];

const root = document.getElementById('root') as HTMLElement;
if (params.get('dir') === 'rtl') root.dir = 'rtl';
performance.mark('fs:render-start');
const plot = createPlot(root, {
  label: 'Daily price',
  dataset: days,
  x: [{ field: 'day', label: 'Day' }],
  y: [{ label: 'Price' }],
  series: [candlestick({ start: 'open', max: 'high', min: 'low', end: 'close', label: 'Price', messages: { start: 'Open', max: 'High', min: 'Low', end: 'Close' } })],
});
performance.mark('fs:first-render');
Object.assign(window, { plot, days, candlestick });
