import { plotAnimation, plotTooltip, sankey } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { from: 'Pay', to: 'Household', euros: 3100 }, { from: 'Side work', to: 'Household', euros: 420 },
  { from: 'Household', to: 'Home', euros: 1420 }, { from: 'Household', to: 'Daily life', euros: 1240 }, { from: 'Household', to: 'Later', euros: 860 },
  { from: 'Home', to: 'Rent', euros: 1180 }, { from: 'Home', to: 'Power', euros: 240 },
  { from: 'Daily life', to: 'Food', euros: 640 }, { from: 'Daily life', to: 'Travel', euros: 290 }, { from: 'Daily life', to: 'Fun', euros: 310 },
  { from: 'Later', to: 'Savings', euros: 560 }, { from: 'Later', to: 'Pension', euros: 300 },
];
const series = [
  sankey<(typeof rows)[number]>({ source: 'from', target: 'to', value: 'euros', label: 'Euros', nodeWidth: 14, nodeGap: 14 }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip() };

export default function Sankey({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Money through a household in a month" legend={false} series={series} {...play} />;
}
