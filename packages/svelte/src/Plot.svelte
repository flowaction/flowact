<!--
  Svelte wrapper over the framework-free plot. The props with a setter that one flush changes go to the plot's `update`
  together, so axes and the series on them change as one; `overlay`, `onHiddenChange`, `onHighlightChange`,
  `onZoomChange`, `onBrush`, `onDrillChange`, and `onTooltipItemChange` call the latest prop; so do `onLegendClick`, which makes the
  legend items buttons, and `onPress`, which listens for a click, when they were set at creation; a change of any other
  prop recreates the plot. The
  `tooltipContent` snippet renders the tooltip's content, mounted with the contexts of this component. Series come from
  the kind factories of `@flowact/chart`.
-->
<script lang="ts" generics="R">
  import { createPlot, type Plot as PlotEngine, type TooltipContext } from '@flowact/chart';
  import { getAllContexts, untrack } from 'svelte';
  import { watch } from './Grid.svelte';
  import { mountSnippet } from './grid.ts';
  import { useInLanguage } from './language.ts';
  import { defined, keep, picked } from './options.ts';
  import { CREATE, OPTIONS, SET, type PlotProps } from './plot.ts';

  const props: PlotProps<R> = $props();
  const filled = useInLanguage('plot', () => props);
  const context = getAllContexts();
  let current: PlotEngine<R> | null = null;

  // A prop built again with the content it had is no change: a derived list whose values stay the same does not rerun the attachment.
  let kept: readonly unknown[] = [];
  const remake = $derived.by(() => (kept = keep(kept, CREATE.map((k) => filled[k]))));

  export function engine(): PlotEngine<R> | null {
    return current;
  }

  /** The attachment reads the props without a setter, so a change to one reruns it and recreates the plot. */
  function attach(host: HTMLElement): () => void {
    void remake;
    const el = host.ownerDocument.createElement('div');
    let tip: ReturnType<typeof mountSnippet<TooltipContext>> | undefined;
    const snippet = untrack(() => props.tooltipContent);
    const plot = untrack(() =>
      createPlot<R>(host, {
        ...defined(filled, OPTIONS),
        overlay: (layout) => props.overlay?.(layout) ?? [],
        onHiddenChange: (hidden) => props.onHiddenChange?.(hidden),
        ...(props.onLegendClick && { onLegendClick: (item) => props.onLegendClick?.(item) }),
        onHighlightChange: (item) => props.onHighlightChange?.(item),
        onZoomChange: (zoom) => props.onZoomChange?.(zoom),
        onBrush: (range) => props.onBrush?.(range),
        onTooltipItemChange: (item) => props.onTooltipItemChange?.(item),
        onDrillChange: (path) => props.onDrillChange?.(path),
        ...(props.onPress && { onPress: (press) => props.onPress?.(press) }),
        ...(props.onMenu && { onMenu: (menu) => props.onMenu?.(menu) }),
        ...(snippet && {
          tooltipContent: (ctx: TooltipContext) => {
            if (tip) tip.set(ctx);
            else tip = mountSnippet(el, snippet, ctx, context);
            return el;
          },
        }),
      }),
    );
    current = plot;
    let shown = untrack(() => SET.map((k) => props[k]));
    watch(
      () => SET.map((k) => props[k]),
      (now) => {
        const changed = SET.filter((_, i) => now[i] !== shown[i]);
        shown = now;
        plot.update(picked(props, changed));
      },
    );
    return () => {
      plot.destroy();
      tip?.unmount();
      current = null;
    };
  }
</script>

<div {@attach attach}></div>
