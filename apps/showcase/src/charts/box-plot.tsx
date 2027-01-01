import { boxPlot, plotAnimation, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';

/** Minutes ten people waited at each bakery. */
export const rows = [
  { bakery: 'Corner', minutes: [2, 3, 3, 4, 4, 5, 5, 6, 7, 16] }, { bakery: 'Mill', minutes: [1, 1, 2, 2, 2, 3, 3, 3, 4, 5] }, { bakery: 'Market', minutes: [4, 6, 7, 8, 9, 10, 11, 12, 14, 18] },
  { bakery: 'Station', minutes: [2, 2, 3, 3, 3, 4, 4, 5, 11, 13] }, { bakery: 'Harbor', minutes: [5, 6, 6, 7, 7, 7, 8, 8, 9, 10] },
];
const series = [boxPlot<(typeof rows)[number]>({ values: 'minutes', label: 'Minutes in the queue' })];
const play = { animation: plotAnimation(), tooltip: plotTooltip() };

export default function BoxPlot({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Minutes in the queue at five bakeries" x={[{ field: 'bakery' }]} legend={false} series={series} {...play} />;
}
