/** The column panel, Vue: the panel and the grid share one `columnState` ref. */
import type { ColumnState, Grid as GridEngine } from '@flowact/grid';
import { ColumnPanel, Grid } from '@flowact/vue';
import { createApp, h, ref, shallowRef } from 'vue';
import { options, panelOptions, saved, store, type GridColumnPanelDemo, type Order } from './grid-column-panel-setup.ts';

const state = shallowRef(saved);
const grid = ref<InstanceType<typeof Grid> | null>(null);

performance.mark('fs:render-start');
createApp({
  setup: () => () => {
    const shared = { ...(state.value && { columnState: state.value }), onColumnStateChange: (next: ColumnState) => void (state.value = next) };
    return [h(ColumnPanel, { ...panelOptions, ...shared }), h(Grid, { ...options, ...shared, ref: grid })];
  },
}).mount('#app');
performance.mark('fs:first-render');

const demo: GridColumnPanelDemo = { current: () => state.value, set: (next) => void (state.value = next) };
const engine = (): GridEngine<Order> | null | undefined => grid.value?.engine as GridEngine<Order> | null | undefined;
Object.defineProperty(window, 'grid', { get: engine, configurable: true });
Object.assign(window, { store, demo });
