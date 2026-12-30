import { bar, plotAnimation, plotHighlight, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { city: 'Utrecht', share: 51 }, { city: 'Copenhagen', share: 49 }, { city: 'Antwerp', share: 33 }, { city: 'Bordeaux', share: 24 },
  { city: 'Ljubljana', share: 21 }, { city: 'Vienna', share: 16 }, { city: 'Seville', share: 9 },
];
const series = [
  bar<(typeof rows)[number]>({ value: 'share', label: 'Trips by bike', labels: (share) => `${share}%`, labelPlacement: 'outside', radius: 4, colorMap: { type: 'piecewise', thresholds: [-Infinity, 30, Infinity], colors: ['var(--fs-chart-2)', 'var(--fs-chart-1)'] } }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip(), highlight: plotHighlight({ fade: 'global' }) };

export default function Ranked({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Trips by bike in seven cities" x={[{ scale: 'linear', position: 'none', max: 60 }]} y={[{ scale: 'band', field: 'city', reverse: true, size: 84 }]} legend={false} series={series} {...play} />;
}
