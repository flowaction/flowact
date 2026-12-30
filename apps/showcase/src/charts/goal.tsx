import { bar, line, plotAnimation, plotTooltip, referenceArea, referenceLine, referencePoint } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { month: 'Jan', orders: 42, returns: 6 }, { month: 'Feb', orders: 48, returns: 7 }, { month: 'Mar', orders: 55, returns: 9 }, { month: 'Apr', orders: 51, returns: 8 },
  { month: 'May', orders: 63, returns: 10 }, { month: 'Jun', orders: 72, returns: 12 }, { month: 'Jul', orders: 88, returns: 15 }, { month: 'Aug', orders: 81, returns: 13 },
];
const references = [
  referenceArea({ y: [60, 80], label: 'Good', labelAt: 'start' }),
  referenceLine({ y: 85, label: 'Goal', labelAt: 'start', dash: [4, 3] }),
];
const series = [
  bar<(typeof rows)[number]>({ value: 'orders', label: 'Orders', radius: 3 }),
  line<(typeof rows)[number]>({ value: 'returns', label: 'Returns' }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip({ trigger: 'axis' }) };

export default function Goal({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Orders against the goal" x={[{ field: 'month' }]} references={references} series={series} {...play} />;
}
