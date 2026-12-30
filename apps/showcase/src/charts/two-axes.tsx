import { bar, line, plotAnimation, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { month: 'Jan', rain: 78, warm: 4 }, { month: 'Feb', rain: 61, warm: 5 }, { month: 'Mar', rain: 55, warm: 9 }, { month: 'Apr', rain: 48, warm: 13 },
  { month: 'May', rain: 52, warm: 17 }, { month: 'Jun', rain: 44, warm: 21 }, { month: 'Jul', rain: 36, warm: 24 }, { month: 'Aug', rain: 41, warm: 24 },
  { month: 'Sep', rain: 58, warm: 19 }, { month: 'Oct', rain: 80, warm: 14 }, { month: 'Nov', rain: 92, warm: 8 }, { month: 'Dec', rain: 86, warm: 5 },
];
const series = [
  bar<(typeof rows)[number]>({ value: 'rain', label: 'Rain', radius: 3, format: (mm) => `${mm} mm` }),
  line<(typeof rows)[number]>({ value: 'warm', label: 'Temperature', y: 'warm', curve: 'monotoneX', format: (degrees) => `${degrees} °C` }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip({ trigger: 'axis' }) };

export default function TwoAxes({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Rain and temperature by month" x={[{ field: 'month' }]} y={[{ label: 'mm' }, { id: 'warm', position: 'end', label: '°C', min: 0 }]} series={series} {...play} />;
}
