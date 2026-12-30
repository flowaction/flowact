import { pie, plotAnimation, plotHighlight, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { on: 'Coal', then: 38, now: 11 }, { on: 'Gas', then: 24, now: 21 }, { on: 'Nuclear', then: 22, now: 17 }, { on: 'Wind', then: 9, now: 31 }, { on: 'Sun', then: 7, now: 20 },
];
const series = [
  pie<(typeof rows)[number]>({ category: 'on', value: 'then', label: '2016', innerRadius: '34%', outerRadius: '60%', padAngle: 2, cornerRadius: 3 }),
  pie<(typeof rows)[number]>({ category: 'on', value: 'now', label: '2026', innerRadius: '65%', outerRadius: '100%', padAngle: 2, cornerRadius: 3, labels: 'percent' }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip(), highlight: plotHighlight({ fade: 'global' }) };

export default function NestedDonut({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Power by source, 2016 inside and 2026 outside"  series={series} {...play} />;
}
