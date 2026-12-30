import { line, plotAnimation, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { year: '2019', bike: 14, bus: 31, car: 48 }, { year: '2020', bike: 19, bus: 17, car: 52 },
  { year: '2021', bike: 23, bus: 20, car: 49 }, { year: '2022', bike: 27, bus: 26, car: 42 },
  { year: '2023', bike: 31, bus: 28, car: 37 }, { year: '2024', bike: 36, bus: 29, car: 32 },
  { year: '2025', bike: 41, bus: 30, car: 27 },
];
const series = [
  line<(typeof rows)[number]>({ value: 'bike', label: 'Bike', curve: 'monotoneX' }),
  line<(typeof rows)[number]>({ value: 'bus', label: 'Bus', curve: 'monotoneX' }),
  line<(typeof rows)[number]>({ value: 'car', label: 'Car', curve: 'monotoneX' }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip({ trigger: 'axis' }) };

export default function Lines({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="How people get to work, percent" x={[{ field: 'year' }]} y={[{ min: 0 }]} series={series} {...play} />;
}
