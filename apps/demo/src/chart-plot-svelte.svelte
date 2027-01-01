<!--
  The plot pages' options through the Svelte wrapper, with each prop that has a setter, and `label`, in state, and a
  tooltip snippet whose component reads a value set above the plot.
-->
<script lang="ts">
  import type { Plot as PlotEngine, PlotOptions, TooltipContext } from '@flowact/chart';
  import { Plot, type PlotExports } from '@flowact/svelte';
  import { setContext } from 'svelte';
  import PlotTip from './chart-plot-tip.svelte';
  import { options, type Week } from './chart-plot-setup.ts';

  setContext('parent-value', 'parent');

  /** An undefined `animation` takes it out; an undefined value of another key keeps it. */
  type Change = { readonly [K in keyof PlotOptions<Week>]?: PlotOptions<Week>[K] | undefined };
  let series = $state.raw<PlotOptions<Week>['series']>(options.series);
  let dataset = $state.raw<PlotOptions<Week>['dataset']>(options.dataset);
  let x = $state.raw<PlotOptions<Week>['x']>(options.x);
  let y = $state.raw<PlotOptions<Week>['y']>(options.y);
  let rotation = $state.raw<PlotOptions<Week>['rotation']>();
  let radius = $state.raw<PlotOptions<Week>['radius']>();
  let tooltipItem = $state.raw<PlotOptions<Week>['tooltipItem']>(options.tooltipItem);
  let cursor = $state.raw<PlotOptions<Week>['cursor']>();
  let drilled = $state.raw<PlotOptions<Week>['drilled']>();
  let label = $state(options.label);
  let loading = $state(false);
  let hidden = $state.raw<PlotOptions<Week>['hidden']>();
  let zoomed = $state.raw<PlotOptions<Week>['zoomed']>();
  let highlighted = $state.raw<PlotOptions<Week>['highlighted']>();
  let references = $state.raw<PlotOptions<Week>['references']>();
  let animation = $state.raw<PlotOptions<Week>['animation']>(options.animation);
  let plot: PlotExports | undefined;

  export function set(change: Change): void {
    series = change.series ?? series;
    dataset = change.dataset ?? dataset;
    x = change.x ?? x;
    y = change.y ?? y;
    rotation = change.rotation ?? rotation;
    radius = change.radius ?? radius;
    tooltipItem = change.tooltipItem ?? tooltipItem;
    cursor = change.cursor ?? cursor;
    drilled = change.drilled ?? drilled;
    label = change.label ?? label;
    loading = change.loading ?? loading;
    hidden = change.hidden ?? hidden;
    zoomed = change.zoomed ?? zoomed;
    highlighted = change.highlighted ?? highlighted;
    references = change.references ?? references;
    if ('animation' in change) animation = change.animation;
  }
  export const engine = (): PlotEngine<unknown> | null | undefined => plot?.engine();
</script>

{#snippet tooltipContent(ctx: TooltipContext)}<PlotTip label={ctx.label} />{/snippet}
<Plot bind:this={plot} {series} {dataset} {x} {y} {rotation} {radius} {label} {loading} {hidden} {references} {animation} {highlighted} {tooltipItem} {cursor} {drilled} drill={options.drill} onDrillChange={options.onDrillChange} {tooltipContent} overlay={options.overlay} legend={options.legend} onHiddenChange={options.onHiddenChange} onLegendClick={options.onLegendClick} onHighlightChange={options.onHighlightChange} zoom={options.zoom} {zoomed} highlight={options.highlight} onZoomChange={options.onZoomChange} onBrush={options.onBrush} tooltip={options.tooltip} onTooltipItemChange={options.onTooltipItemChange} onPress={options.onPress} onMenu={options.onMenu} />
