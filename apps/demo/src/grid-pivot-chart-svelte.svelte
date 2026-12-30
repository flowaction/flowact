<!-- Pivot to chart through the Svelte wrapper: the grid's `onRowsChange`, and a call after the grid a new `pivot` makes, set the chart's `data` prop. -->
<script lang="ts">
  import type { Chart as ChartEngine } from '@flowact/chart';
  import type { Grid as GridEngine, GridPivot } from '@flowact/grid';
  import { Chart, Grid, type ChartExports, type GridExports } from '@flowact/svelte';
  import { flushSync } from 'svelte';
  import { chartOptions, gridOptions, link, PIVOT, type Task } from './grid-pivot-chart-setup.ts';

  let pivot = $state.raw<GridPivot>(PIVOT);
  let data = $state.raw(chartOptions.data);
  let grid: GridExports | undefined;
  let chart: ChartExports | undefined;

  export const gridEngine = (): GridEngine<Task> | null | undefined => grid?.engine() as GridEngine<Task> | null | undefined;
  export const chartEngine = (): ChartEngine<unknown> | null | undefined => chart?.engine();
  export const update = (): void => {
    const g = gridEngine();
    if (g) data = link(g);
  };
  /** The prop change makes a new grid in the flush, so its series is read after it. */
  export const setPivot = (next: GridPivot): void => {
    pivot = next;
    flushSync();
    update();
  };
</script>

<div class="grid"><Grid bind:this={grid} {...gridOptions} {pivot} onRowsChange={update} /></div>
<Chart bind:this={chart} {...chartOptions} {data} />
