import { plotAnimation, plotHighlight, plotTooltip, treemap } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { id: 'Photos' }, { id: 'Trips', in: 'Photos', size: 48 }, { id: 'Family', in: 'Photos', size: 36 }, { id: 'Screens', in: 'Photos', size: 9 },
  { id: 'Films' }, { id: 'Series', in: 'Films', size: 41 }, { id: 'Movies', in: 'Films', size: 27 },
  { id: 'Apps' }, { id: 'Games', in: 'Apps', size: 30 }, { id: 'Maps', in: 'Apps', size: 12 }, { id: 'Chat', in: 'Apps', size: 17 },
  { id: 'Music' }, { id: 'Albums', in: 'Music', size: 16 }, { id: 'Podcasts', in: 'Music', size: 8 },
] as { id: string; in?: string; size?: number }[];
const series = [
  treemap<(typeof rows)[number]>({ node: 'id', parent: 'in', value: 'size', category: 'id', label: 'GB', padding: [3, 1] }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip(), highlight: plotHighlight({ fade: 'global' }) };

export default function Treemap({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="What fills a phone, GB" legend={false} series={series} {...play} />;
}
