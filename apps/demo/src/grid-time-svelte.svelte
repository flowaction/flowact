<!-- The time column pages' options through the Svelte wrapper, with `zone` and `timeMessages` as props. -->
<script lang="ts">
  import type { Grid as GridEngine, GridOptions } from '@flowact/grid';
  import { Grid, type GridExports } from '@flowact/svelte';
  import { options, type Issue } from './grid-time-setup.ts';

  let zone = $state<string>(options.zone);
  let timeMessages = $state.raw<GridOptions<Issue>['timeMessages']>(options.timeMessages);
  let grid: GridExports | undefined;

  export const setZone = (next: string): void => void (zone = next);
  export const setTimeMessages = (next: GridOptions<Issue>['timeMessages']): void => void (timeMessages = next);
  export const engine = (): GridEngine<Issue> | null | undefined => grid?.engine();
</script>

<Grid bind:this={grid} {...options} {zone} {timeMessages} />
