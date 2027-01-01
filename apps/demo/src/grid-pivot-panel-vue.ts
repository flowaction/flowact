/** Pivot with its settings panel, Vue: the panel and the grid share `pivot` and `columnState` refs. */
import type { ColumnState, Grid as GridEngine, GridPivot } from '@flowact/grid';
import { Grid, PivotPanel } from '@flowact/vue';
import { createApp, h, ref, shallowRef } from 'vue';
import { LOCALE } from './messages.ts';
import { moreValues, options, store, type GridPivotPanelDemo, type Task } from './grid-pivot-setup.ts';

const pivot = shallowRef<GridPivot>(options.pivot);
const columnState = shallowRef<ColumnState>();
const grid = ref<InstanceType<typeof Grid> | null>(null);

performance.mark('fs:render-start');
createApp({
  setup: () => () => [
    h(PivotPanel, {
      columns: options.columns,
      moreValues,
      pivot: pivot.value,
      ...(columnState.value && { columnState: columnState.value }),
      ...LOCALE,
      onPivotChange: (next: GridPivot) => void (pivot.value = next),
      onColumnStateChange: (s: ColumnState) => void (columnState.value = s),
    }),
    h(Grid, {
      ...options,
      pivot: pivot.value,
      ...(columnState.value && { columnState: columnState.value }),
      onColumnStateChange: (s: ColumnState) => void (columnState.value = s),
      ref: grid,
    }),
  ],
}).mount('#app');
performance.mark('fs:first-render');

const demo: GridPivotPanelDemo = { current: () => pivot.value };
const engine = (): GridEngine<Task> | null | undefined => grid.value?.engine as GridEngine<Task> | null | undefined;
Object.defineProperty(window, 'grid', { get: engine, configurable: true });
Object.assign(window, { store, demo });
