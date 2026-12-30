/** Chart demo, Vue: the vanilla page's data and options through the Vue wrapper, with `data` and `zone` as props. */
import type { Chart as ChartEngine } from '@flowact/chart';
import { Chart } from '@flowact/vue';
import { createApp, h, ref, shallowRef } from 'vue';
import { addPeriod, data as initial, onData, onPeriods, options, ready, record, store, type ChartDemo } from './chart-setup.ts';

await ready;

const data = shallowRef(initial());
const periods = shallowRef(options.areas);
const zone = ref(options.zone);
const chart = ref<InstanceType<typeof Chart> | null>(null);

performance.mark('fs:render-start');
const app = createApp({ setup: () => () => h(Chart, { ...options, data: data.value, zone: zone.value, areas: periods.value, rangeButtons: periods.value, ref: chart }) });
app.mount('#root');
performance.mark('fs:first-render');

onData((d) => void (data.value = d));
onPeriods((p) => void (periods.value = p));
const demo: ChartDemo = { record, setZone: (z) => void (zone.value = z), addPeriod, unmount: () => app.unmount() };
const engine = (): ChartEngine<unknown> | null | undefined => chart.value?.engine;
Object.defineProperty(window, 'chart', { get: engine, configurable: true });
Object.assign(window, { store, demo });
