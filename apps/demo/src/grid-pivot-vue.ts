/** Pivot, Vue: the pivot pages' options through the Vue wrapper, with `pivot` as a prop. */
import type { Grid as GridEngine, GridPivot } from '@flowact/grid';
import { Grid } from '@flowact/vue';
import { createApp, h, ref, shallowRef } from 'vue';
import { options, store, type GridPivotDemo, type Task } from './grid-pivot-setup.ts';

const pivot = shallowRef<GridPivot>(options.pivot);
const grid = ref<InstanceType<typeof Grid> | null>(null);

performance.mark('fs:render-start');
createApp({ setup: () => () => h(Grid, { ...options, pivot: pivot.value, ref: grid }) }).mount('#root');
performance.mark('fs:first-render');

const demo: GridPivotDemo = { pivot: (next) => void (pivot.value = next) };
const engine = (): GridEngine<Task> | null | undefined => grid.value?.engine as GridEngine<Task> | null | undefined;
Object.defineProperty(window, 'grid', { get: engine, configurable: true });
Object.assign(window, { store, demo });
