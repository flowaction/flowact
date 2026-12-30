import { bar, plotAnimation, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { month: 'Jan', saved: 320, spent: -140 }, { month: 'Feb', saved: 280, spent: -90 }, { month: 'Mar', saved: 190, spent: -260 }, { month: 'Apr', saved: 340, spent: -120 },
  { month: 'May', saved: 300, spent: -180 }, { month: 'Jun', saved: 260, spent: -410 }, { month: 'Jul', saved: 120, spent: -520 }, { month: 'Aug', saved: 310, spent: -150 },
];
const series = [
  bar<(typeof rows)[number]>({ value: 'saved', label: 'Put in', stack: 'pot', radius: 3 }),
  bar<(typeof rows)[number]>({ value: 'spent', label: 'Taken out', stack: 'pot', stackOffset: 'diverging', radius: 3 }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip({ trigger: 'axis' }) };

export default function OverUnder({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="A savings pot by month" x={[{ field: 'month' }]} series={series} {...play} />;
}
