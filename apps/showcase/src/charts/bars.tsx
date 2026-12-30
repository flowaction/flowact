import { bar, plotAnimation, plotHighlight, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { day: 'Mon', bread: 120, cake: 34, coffee: 210 }, { day: 'Tue', bread: 132, cake: 30, coffee: 224 }, { day: 'Wed', bread: 118, cake: 42, coffee: 238 },
  { day: 'Thu', bread: 140, cake: 48, coffee: 246 }, { day: 'Fri', bread: 168, cake: 74, coffee: 290 }, { day: 'Sat', bread: 226, cake: 131, coffee: 342 },
];
const series = [
  bar<(typeof rows)[number]>({ value: 'bread', label: 'Bread', radius: 3 }),
  bar<(typeof rows)[number]>({ value: 'cake', label: 'Cake', radius: 3 }),
  bar<(typeof rows)[number]>({ value: 'coffee', label: 'Coffee', radius: 3 }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip(), highlight: plotHighlight({ fade: 'global' }) };

export default function Bars({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Sales of a bakery by day" x={[{ field: 'day' }]} series={series} {...play} />;
}
