import { gauge, plotAnimation } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [{ full: 72 }];
const play = { animation: plotAnimation() };

export default function Gauge({ data = rows }: { data?: typeof rows }) {
  const series = [gauge({ value: data[0]!.full, min: 0, max: 100, startAngle: -110, endAngle: 110, innerRadius: '74%', cornerRadius: '50%', label: 'Charged', format: (share) => `${share}%` })];
  return <Plot label="Battery of a delivery van" series={series} {...play} />;
}
