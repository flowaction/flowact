import { line, plotAnimation, plotTooltip, plotZoom, timeAxis } from '@flowact/chart';
import { Plot } from '@flowact/react';
import { isoDate, keyField } from '@flowact/time';

export const rows = Array.from({ length: 180 }, (_, i) => ({
  on: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
  visitors: Math.round(900 + i * 6 + 260 * Math.sin((i / 7) * 2 * Math.PI) + 180 * Math.sin(i / 23) + ((i * 97) % 140)),
}));
const x = [timeAxis({ time: keyField<(typeof rows)[number]>('on', isoDate), zone: 'UTC', zoom: { slider: true, min: 7 } })];
const series = [
  line<(typeof rows)[number]>({ value: 'visitors', label: 'Visitors', area: true, marks: false }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip({ trigger: 'axis' }), zoom: plotZoom() };

export default function Zoom({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Visitors by day" x={x} series={series} {...play} />;
}
