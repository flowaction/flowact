import { funnel, plotAnimation, plotHighlight, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { step: 'Saw the shop', people: 4200 }, { step: 'Looked at a bike', people: 2650 }, { step: 'Took a test ride', people: 1240 }, { step: 'Chose a size', people: 720 }, { step: 'Bought it', people: 410 },
];
const series = [
  funnel<(typeof rows)[number]>({ category: 'step', value: 'people', label: 'People', gap: 4, cornerRadius: 4, curve: 'linear', orientation: 'horizontal' }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip(), highlight: plotHighlight({ fade: 'global' }) };

export default function Funnel({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="From the window to the till"  series={series} {...play} />;
}
