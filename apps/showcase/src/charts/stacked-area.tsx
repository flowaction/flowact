import { line, plotAnimation, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = Array.from({ length: 24 }, (_, hour) => {
  const sun = Math.max(0, Math.round(34 * Math.sin(((hour - 6) / 13) * Math.PI)));
  const use = Math.round(38 + 13 * Math.sin(((hour - 9) / 24) * 2 * Math.PI) + (hour > 16 && hour < 22 ? 9 : 0));
  const wind = 12 + ((hour * 5) % 7);
  return { hour: `${String(hour).padStart(2, '0')}:00`, sun, wind, gas: Math.max(3, use - sun - wind) };
});
const series = [
  line<(typeof rows)[number]>({ value: 'wind', label: 'Wind', area: true, stack: 'power', curve: 'monotoneX', marks: false }),
  line<(typeof rows)[number]>({ value: 'sun', label: 'Sun', area: true, stack: 'power', curve: 'monotoneX', marks: false }),
  line<(typeof rows)[number]>({ value: 'gas', label: 'Gas', area: true, stack: 'power', curve: 'monotoneX', marks: false }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip({ trigger: 'axis' }) };

export default function StackedArea({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Power by source over one day, GW" x={[{ field: 'hour' }]} series={series} {...play} />;
}
