import { plotAnimation, plotHighlight, plotTooltip, radialBar } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { goal: 'Sleep', done: 88 }, { goal: 'Steps', done: 74 }, { goal: 'Water', done: 61 }, { goal: 'Reading', done: 42 },
];
const series = [
  radialBar<(typeof rows)[number]>({ value: 'done', label: 'Done', cornerRadius: 6, format: (share) => `${share}%` }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip(), highlight: plotHighlight({ fade: 'global' }) };

export default function Rings({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Four goals of a day" rotation={[{ scale: 'linear', min: 0, max: 100, domainLimit: 'strict', tickInterval: 1000, end: 270, position: 'none' }]} radius={[{ field: 'goal', scale: 'band', inner: 0.3, reverse: true }]} legend={false} series={series} {...play} />;
}
