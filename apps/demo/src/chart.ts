/** Chart demo, vanilla: the chart pages' data and options (chart-setup.ts, which lists the query parameters) in the engine. */
import { createChart } from '@flowact/chart';
import { addPeriod, data, onData, onPeriods, options, periods, ready, record, store, type ChartDemo } from './chart-setup.ts';

await ready;

const root = document.getElementById('root') as HTMLElement;
performance.mark('fs:render-start');
let chart = createChart(root, { ...options, data: data() });
void root.offsetHeight;
performance.mark('fs:first-render');
onData((d) => chart.setData(d));
onPeriods((p) => {
  chart.setAreas(p);
  chart.setRangeButtons(p);
});
const demo: ChartDemo = {
  record,
  addPeriod,
  setZone(zone) {
    chart.destroy();
    chart = createChart(root, { ...options, data: data(), zone, ...(options.areas.length > 0 && { areas: periods(), rangeButtons: periods() }) });
    Object.assign(window, { chart });
  },
  unmount: () => chart.destroy(),
};
Object.assign(window, { chart, store, demo, createChart, chartOptions: options, chartData: data });
