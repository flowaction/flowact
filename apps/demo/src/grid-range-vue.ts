/** Grid range mode, Vue: the vanilla range page's server and options through the Vue wrapper. */
import type { QuerySupport } from '@flowact/data';
import type { Grid as GridEngine } from '@flowact/grid';
import { Grid } from '@flowact/vue';
import { createApp, h, ref, shallowRef } from 'vue';
import { connection, options, server, store, support as initial, type GridRangeDemo, type Item } from './grid-range-setup.ts';

const support = shallowRef(initial);
const grid = ref<InstanceType<typeof Grid> | null>(null);

performance.mark('fs:render-start');
createApp({ setup: () => () => h(Grid, { ...options, support: support.value, ref: grid }) }).mount('#root');
performance.mark('fs:first-render');

const demo: GridRangeDemo = { support: (next: QuerySupport) => void (support.value = next) };
const engine = (): GridEngine<Item> | null | undefined => grid.value?.engine as GridEngine<Item> | null | undefined;
Object.defineProperty(window, 'grid', { get: engine, configurable: true });
Object.assign(window, { store, connection, server, demo });
