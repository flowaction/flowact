/** The Svelte chart's props, exports, and the props whose change recreates it. */
import type { Chart as ChartEngine, ChartOptions } from '@flowact/chart';
import type { AnyRecord, Props } from './grid.ts';
import { CHART, keysOf } from './options.ts';

export type ChartProps<R = AnyRecord> = Props<ChartOptions<R>>;

export interface ChartExports<R = AnyRecord> {
  /** The chart instance, from the first effect run until destroy. */
  engine(): ChartEngine<R> | null;
}

export const CREATE = keysOf(CHART, 'recreate');
export const LIVE = keysOf(CHART, 'live');
export const OPTIONS = keysOf(CHART, 'recreate', 'setter');
