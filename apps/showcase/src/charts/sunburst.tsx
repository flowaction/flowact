import { plotAnimation, plotHighlight, plotTooltip, sunburst } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { id: 'Roots' }, { id: 'Carrot', in: 'Roots', grams: 300 }, { id: 'Potato', in: 'Roots', grams: 420 }, { id: 'Leek', in: 'Roots', grams: 160 },
  { id: 'Beans' }, { id: 'White', in: 'Beans', grams: 240 }, { id: 'Lentils', in: 'Beans', grams: 180 },
  { id: 'Broth', grams: 520 },
  { id: 'Greens' }, { id: 'Kale', in: 'Greens', grams: 140 }, { id: 'Parsley', in: 'Greens', grams: 60 },
] as { id: string; in?: string; grams?: number }[];
const series = [
  sunburst<(typeof rows)[number]>({ node: 'id', parent: 'in', value: 'grams', label: 'Grams', innerRadius: '18%' }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip(), highlight: plotHighlight({ fade: 'global' }) };

export default function Sunburst({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="What is in the soup, grams" legend={false} series={series} {...play} />;
}
