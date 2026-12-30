<!-- The vanilla chart page's data and options through the Svelte wrapper, with `data` and `zone` as props. -->
<script lang="ts">
  import type { Chart as ChartEngine, ChartRange, ChartData } from '@flowact/chart';
  import { Chart, type ChartExports } from '@flowact/svelte';
  import { data as initial, options, type Row } from './chart-setup.ts';

  let data = $state.raw(initial());
  let zone = $state(options.zone);
  let periods = $state.raw(options.areas);
  let chart: ChartExports | undefined;

  export const show = (d: ChartData<Row>): void => void (data = d);
  export const setZone = (z: string): void => void (zone = z);
  export const showPeriods = (p: readonly ChartRange[]): void => void (periods = p);
  export const engine = (): ChartEngine<unknown> | null | undefined => chart?.engine();
</script>

<Chart bind:this={chart} {...options} {data} {zone} areas={periods} rangeButtons={periods} />
