<!--
  Svelte wrapper over the framework-free chart. Changes of `data`, `areas`, and `rangeButtons` go through the chart's
  setters, so a pressed range button survives them; `onBrush`, `onPress`, and `onMenu` call the latest prop; a change of any other prop
  recreates the chart.
-->
<script lang="ts" generics="R">
  import { createChart, type Chart as ChartEngine } from '@flowact/chart';
  import { untrack } from 'svelte';
  import { watch } from './Grid.svelte';
  import { CREATE, LIVE, OPTIONS, type ChartProps } from './chart.ts';
  import { useInLanguage } from './language.ts';
  import { defined, given, keep, live as liveOf } from './options.ts';

  const props: ChartProps<R> = $props();
  const filled = useInLanguage('chart', () => props);
  let current: ChartEngine<R> | null = null;

  // A prop built again with the content it had is no change: a derived list whose values stay the same does not rerun the attachment.
  let kept: readonly unknown[] = [];
  const remake = $derived.by(() => (kept = keep(kept, [...CREATE.map((k) => filled[k]), ...given(props, LIVE)])));

  export function engine(): ChartEngine<R> | null {
    return current;
  }

  /** The attachment reads the props without a setter, so a change to one reruns it and recreates the chart. */
  function attach(host: HTMLElement): () => void {
    void remake;
    const chart = untrack(() => createChart<R>(host, { ...defined(filled, OPTIONS), ...liveOf(() => props, LIVE), onBrush: (range) => props.onBrush?.(range), ...(props.onPress && { onPress: (press) => props.onPress?.(press) }), ...(props.onMenu && { onMenu: (menu) => props.onMenu?.(menu) }) }));
    current = chart;
    watch(() => props.data, (data) => chart.setData(data));
    watch(() => props.areas, (a) => chart.setAreas(a ?? []));
    watch(() => props.rangeButtons, (b) => chart.setRangeButtons(b ?? []));
    return () => {
      chart.destroy();
      current = null;
    };
  }
</script>

<div {@attach attach}></div>
