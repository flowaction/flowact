import { pie, plotAnimation, plotHighlight, plotLegend, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { on: 'Rent', month: 1180 }, { on: 'Food', month: 540 }, { on: 'Travel', month: 260 }, { on: 'Fun', month: 310 }, { on: 'Savings', month: 420 },
];
const legend = plotLegend({ position: 'end', direction: 'column' });
const series = [
  pie<(typeof rows)[number]>({ category: 'on', value: 'month', innerRadius: '62%', padAngle: 2, cornerRadius: 4, label: 'Spent' }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip(), highlight: plotHighlight({ fade: 'global' }) };

export default function Donut({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Where a month of pay goes" legend={legend} series={series} {...play} />;
}
