/** The Svelte plot's props, exports, the props whose change recreates it, and the ones that go to its `update`. */
import type { Plot as PlotEngine, PlotOptions, TooltipContext } from '@flowact/chart';
import type { Snippet } from 'svelte';
import type { AnyRecord, Props } from './grid.ts';
import { PLOT, keysOf } from './options.ts';

/** The core options, with a snippet in place of the `tooltipContent` function. */
export interface PlotProps<R = AnyRecord> extends Props<Omit<PlotOptions<R>, 'tooltipContent'>> {
  /** Renders the tooltip's content in place of its label and values. Whether it is set is read when the plot is created. */
  readonly tooltipContent?: Snippet<[TooltipContext]> | undefined;
}

export interface PlotExports<R = AnyRecord> {
  /** The plot instance, from the first effect run until destroy. */
  engine(): PlotEngine<R> | null;
}

export const CREATE = keysOf(PLOT, 'recreate');
export const OPTIONS = keysOf(PLOT, 'recreate', 'setter');
export const SET = keysOf(PLOT, 'setter');
