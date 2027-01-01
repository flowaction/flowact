import type { Table } from '../parts/tables.ts';
import type { Drawn, LegendItem } from './layout.ts';
import type { LegendPlug } from './legend.ts';
import type { OverviewStrip } from './overview.ts';

/**
 * What the output functions (`plotScene`, `plotSheet`) read of a plot and its public API does not give, at the moment of
 * the call: the last draw's size, the draw itself to make again with the scene's text widths, the legend, the tables,
 * the names, the direction and locale, and the root its CSS variables are read on.
 */
export interface PlotState {
  readonly width: number;
  readonly height: number;
  readonly rtl: boolean;
  /** The table caption's start: the plot's label. */
  readonly name: string;
  /** The image's name, as the svg's `aria-label`. */
  readonly summary: string;
  /** The resolved BCP 47 locale of the plot's text. */
  readonly locale: string;
  readonly root: HTMLElement;
  /** The legend's items; none while the plot shows no legend or loads. */
  readonly legend: readonly LegendItem[];
  /** The `plotLegend` legend. Undefined for the plain list (`legend: true`), which draws each item's color and text only. */
  readonly legendPlug?: Pick<LegendPlug, 'toggle'> | undefined;
  /** The screen's draw at its size with text measured by `measure` and mark colors read by `color`; undefined while loading. */
  draw(measure: (text: string, size?: number) => number, color?: (value: string) => string): Drawn | undefined;
  tables(): readonly Table[];
  /** The overview strips under the image, top to bottom. */
  strips?: (() => readonly OverviewStrip[]) | undefined;
}

/** Registered by `createPlot`. `src/index.ts` does not export it. */
export const PLOT_STATE = new WeakMap<object, () => PlotState>();
