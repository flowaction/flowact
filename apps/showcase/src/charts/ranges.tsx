import { plotAnimation, plotHighlight, plotTooltip, rangeBar } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { city: 'Oslo', low: -7, high: 22 }, { city: 'Berlin', low: -3, high: 25 }, { city: 'Porto', low: 6, high: 26 }, { city: 'Athens', low: 7, high: 34 },
  { city: 'Cairo', low: 9, high: 36 }, { city: 'Nairobi', low: 12, high: 27 }, { city: 'Singapore', low: 24, high: 32 },
];
const series = [
  rangeBar<(typeof rows)[number]>({ start: 'low', end: 'high', label: 'Coldest to warmest month', radius: 7, format: (degrees) => `${degrees} °C` }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip(), highlight: plotHighlight({ fade: 'global' }) };

export default function Ranges({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Coldest to warmest month in seven cities" x={[{ scale: 'linear', format: (degrees) => `${degrees}°` }]} y={[{ scale: 'band', field: 'city', reverse: true, size: 76 }]} legend={false} series={series} {...play} />;
}
