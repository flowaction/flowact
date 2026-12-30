import { heatmap, plotAnimation, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].flatMap((day, d) =>
  Array.from({ length: 12 }, (_, h) => {
    const rush = 60 * Math.exp(-((h - 1.5) ** 2) / 3) + 45 * Math.exp(-((h - 5.5) ** 2) / 4);
    return { day, hour: `${7 + h}`, guests: Math.round((d > 4 ? 30 + 55 * Math.exp(-((h - 5) ** 2) / 9) : rush) + ((d * 7 + h * 5) % 9)) };
  }),
);
const series = [
  heatmap<(typeof rows)[number]>({ value: 'guests', label: 'Guests', colorMap: { type: 'piecewise', thresholds: [0, 20, 40, 60, 80, 100], colors: [1, 3, 5, 7, 9].map((step) => `var(--fs-seq-${step})`) } }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip() };

export default function BusyHours({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Guests of a café by day and hour" x={[{ field: 'hour' }]} y={[{ scale: 'band', field: 'day', reverse: true, size: 40 }]} series={series} {...play} />;
}
