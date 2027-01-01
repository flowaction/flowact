import { bullet, plotAnimation, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { goal: 'Orders', now: 86, plan: 80, low: 40, fair: 70, good: 100 },
  { goal: 'Buyers', now: 52, plan: 65, low: 30, fair: 60, good: 100 },
  { goal: 'On time', now: 91, plan: 95, low: 60, fair: 85, good: 100 },
  { goal: 'Views', now: 38, plan: 50, low: 25, fair: 60, good: 100 },
];
const series = [
  bullet<(typeof rows)[number]>({ value: 'now', target: 'plan', label: 'Now, %', ranges: [{ to: 'low', label: 'Low' }, { to: 'fair', label: 'Fair' }, { to: 'good', label: 'Good' }] }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip() };

export default function Bullet({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="The shop against its plan" x={[{ scale: 'linear' }]} y={[{ scale: 'band', field: 'goal', reverse: true }]} series={series} {...play} />;
}
