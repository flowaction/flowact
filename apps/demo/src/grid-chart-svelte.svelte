<!-- Grid to chart through the Svelte wrapper: the grid's selection callbacks set the chart's `data` prop. -->
<script lang="ts">
  import type { Chart as ChartEngine } from '@flowact/chart';
  import type { Grid as GridEngine } from '@flowact/grid';
  import { Chart, Grid, type ChartExports, type GridExports } from '@flowact/svelte';
  import { chartOptions, gridOptions, link, type Issue } from './grid-chart-setup.ts';

  let data = $state.raw(chartOptions.data);
  let grid: GridExports | undefined;
  let chart: ChartExports | undefined;

  export const gridEngine = (): GridEngine<Issue> | null | undefined => grid?.engine() as GridEngine<Issue> | null | undefined;
  export const chartEngine = (): ChartEngine<unknown> | null | undefined => chart?.engine();
  const update = (): void => {
    const g = gridEngine();
    if (g) data = link(g);
  };
</script>

<div class="grid"><Grid bind:this={grid} {...gridOptions} onSelectionChange={update} onRowsChange={update} onColumnStateChange={update} /></div>
<Chart bind:this={chart} {...chartOptions} {data} />
