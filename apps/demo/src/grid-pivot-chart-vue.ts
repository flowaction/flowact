/** Pivot to chart, Vue: the grid's `engine`, watched for the grid a new `pivot` makes, and `onRowsChange` set the chart's `data` prop. */
import type { Chart as ChartEngine } from '@flowact/chart';
import type { Grid as GridEngine, GridPivot } from '@flowact/grid';
import { Chart, Grid } from '@flowact/vue';
import { createApp, h, ref, shallowRef, watch } from 'vue';
import { chartOptions, gridOptions, link, PIVOT, store, type PivotChartDemo, type Task } from './grid-pivot-chart-setup.ts';

const pivot = shallowRef<GridPivot>(PIVOT);
const data = shallowRef(chartOptions.data);
const grid = ref<InstanceType<typeof Grid> | null>(null);
const chart = ref<InstanceType<typeof Chart> | null>(null);
const engine = (): GridEngine<Task> | null | undefined => grid.value?.engine as GridEngine<Task> | null | undefined;
const update = (): void => {
  const g = engine();
  if (g) data.value = link(g);
};
watch(engine, update);

performance.mark('fs:render-start');
createApp({
  setup: () => () => [
    h('div', { class: 'grid' }, [h(Grid, { ...gridOptions, pivot: pivot.value, ref: grid, onRowsChange: update })]),
    h(Chart, { ...chartOptions, data: data.value, ref: chart }),
  ],
}).mount('#root');
performance.mark('fs:first-render');

const demo: PivotChartDemo = { pivot: (next) => void (pivot.value = next) };
Object.defineProperty(window, 'grid', { get: engine, configurable: true });
Object.defineProperty(window, 'chart', { get: (): ChartEngine<unknown> | null | undefined => chart.value?.engine, configurable: true });
Object.assign(window, { store, demo });
