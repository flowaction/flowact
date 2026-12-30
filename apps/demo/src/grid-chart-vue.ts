/** Grid to chart, Vue: the grid's selection events set the chart's `data` prop. */
import type { Chart as ChartEngine } from '@flowact/chart';
import type { Grid as GridEngine } from '@flowact/grid';
import { Chart, Grid } from '@flowact/vue';
import { createApp, h, ref, shallowRef } from 'vue';
import { chartOptions, gridOptions, link, store, type Issue } from './grid-chart-setup.ts';

const data = shallowRef(chartOptions.data);
const grid = ref<InstanceType<typeof Grid> | null>(null);
const chart = ref<InstanceType<typeof Chart> | null>(null);
const engine = (): GridEngine<Issue> | null | undefined => grid.value?.engine as GridEngine<Issue> | null | undefined;
const update = (): void => {
  const g = engine();
  if (g) data.value = link(g);
};

performance.mark('fs:render-start');
createApp({
  setup: () => () => [
    h('div', { class: 'grid' }, [h(Grid, { ...gridOptions, ref: grid, onSelectionChange: update, onRowsChange: update, onColumnStateChange: update })]),
    h(Chart, { ...chartOptions, data: data.value, ref: chart }),
  ],
}).mount('#root');
performance.mark('fs:first-render');

Object.defineProperty(window, 'grid', { get: engine, configurable: true });
Object.defineProperty(window, 'chart', { get: (): ChartEngine<unknown> | null | undefined => chart.value?.engine, configurable: true });
Object.assign(window, { store });
