import { plotAnimation, plotTooltip, waterfall } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { step: 'Pay', euros: 2850 }, { step: 'Rent', euros: -920 }, { step: 'Food', euros: -460 }, { step: 'Train', euros: -130 },
  { step: 'Left to spend', all: true }, { step: 'Bike sold', euros: 240 }, { step: 'Holiday', euros: -690 }, { step: 'Saved', all: true },
] as { step: string; euros?: number; all?: boolean }[];
const series = [
  waterfall<(typeof rows)[number]>({ value: 'euros', total: 'all', label: 'Euros', labels: 'value', radius: 2 }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip() };

export default function Waterfall({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="The pay of May" x={[{ field: 'step' }]} series={series} {...play} />;
}
