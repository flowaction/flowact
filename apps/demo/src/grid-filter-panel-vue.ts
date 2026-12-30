/** The filter tree panel, Vue: the panel and the grid share one `where` ref. */
import type { FilterNode, Grid as GridEngine } from '@flowact/grid';
import { FilterPanel, Grid } from '@flowact/vue';
import { createApp, h, ref, shallowRef } from 'vue';
import { options, server, store, whereState, type GridFilterPanelDemo, type Item } from './grid-range-setup.ts';
import { LOCALE } from './messages.ts';

const where = shallowRef<FilterNode>();
const grid = ref<InstanceType<typeof Grid> | null>(null);

performance.mark('fs:render-start');
createApp({
  setup: () => () => [
    h(FilterPanel, {
      columns: options.columns,
      support: options.support,
      ...(where.value && { where: where.value }),
      onWhereChange: (next: FilterNode | undefined) => void (where.value = next),
    }),
    h(Grid, { ...options, ...LOCALE, columnState: whereState(where.value), ref: grid }),
  ],
}).mount('#app');
performance.mark('fs:first-render');

const demo: GridFilterPanelDemo = { current: () => where.value, set: (next) => void (where.value = next) };
const engine = (): GridEngine<Item> | null | undefined => grid.value?.engine as GridEngine<Item> | null | undefined;
Object.defineProperty(window, 'grid', { get: engine, configurable: true });
Object.assign(window, { store, server, demo });
