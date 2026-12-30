import { bar, plotAnimation, plotHighlight, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { age: '16 to 24', phone: 71, laptop: 18, tv: 11 }, { age: '25 to 34', phone: 58, laptop: 25, tv: 17 }, { age: '35 to 49', phone: 41, laptop: 27, tv: 32 },
  { age: '50 to 64', phone: 24, laptop: 22, tv: 54 }, { age: '65 and up', phone: 12, laptop: 14, tv: 74 },
];
const series = [
  bar<(typeof rows)[number]>({ value: 'phone', label: 'Phone', stack: 'all', stackOffset: 'expand' }),
  bar<(typeof rows)[number]>({ value: 'laptop', label: 'Laptop', stack: 'all' }),
  bar<(typeof rows)[number]>({ value: 'tv', label: 'TV', stack: 'all' }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip(), highlight: plotHighlight({ fade: 'global' }) };

export default function Shares({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="What people watch films on, by age" x={[{ scale: 'linear', format: (share) => `${Math.round(Number(share) * 100)}%` }]} y={[{ scale: 'band', field: 'age', reverse: true, size: 76 }]} series={series} {...play} />;
}
