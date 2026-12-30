import { bar, candlestick, plotAnimation, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = Array.from({ length: 30 }, (_, i) => {
  const at = (day: number) => 48 + 7 * Math.sin(day / 5) + 3 * Math.cos(day * 1.7) + day * 0.3;
  const [open, close] = [Math.round(at(i) * 10) / 10, Math.round(at(i + 1) * 10) / 10];
  return { day: `Mar ${i + 1}`, open, close, high: Math.max(open, close) + 1 + (i % 3) * 0.6, low: Math.min(open, close) - 1 - (i % 4) * 0.5, traded: 900 + ((i * 733) % 2100) };
});
const series = [
  bar<(typeof rows)[number]>({ value: 'traded', label: 'Traded', y: 'traded' }),
  candlestick<(typeof rows)[number]>({ start: 'open', max: 'high', min: 'low', end: 'close', label: 'Price', messages: { start: 'Open', max: 'High', min: 'Low', end: 'Close' } }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip({ trigger: 'axis' }) };

export default function Candles({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Price of a share over a month" x={[{ field: 'day' }]} y={[{ min: 34 }, { id: 'traded', position: 'none', max: 12000 }]} series={series} {...play} />;
}
