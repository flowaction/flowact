import type { WallTime } from '@flowact/time';
import type { Axis, Tick } from './axis.ts';
import type { Chart, ChartRange } from './chart.ts';
import type { Box, CursorPoints } from './parts/cursor.ts';
import type { LegendEntry } from './parts/legend.ts';
import type { TableRows } from './parts/table.ts';

/**
 * What the data adds to a draw: the image's name, the legend, and its plot at a width over a base line `base` px down.
 * The name tells what the plot shows: the values on the axis, the whole buckets it meets, the bins, or the days.
 */
export interface Layer {
  readonly summary: string;
  readonly legend: readonly LegendEntry[];
  plot(width: number, base: number): Plot | undefined;
  /** The count axis's highest value and its lowest (0, or below 0): its numbers take a gutter at the plot's inline start. */
  readonly counts?: readonly [peak: number, low: number];
  /** The values drawn, which only the keyboard and the open table read. */
  points(): Points;
}
/**
 * The values a layer draws, one row a point in axis order: the data's values, not the points sampling keeps. Rows are
 * made on demand, so a large series costs nothing until the keyboard or the table reads it.
 */
export interface Points extends TableRows, CursorPoints {
  /** Row `i`'s values that `row` writes, one per series, as numbers; none for records. */
  values?(i: number): readonly (number | null)[];
  /** Row `i`'s time on a time axis, where a keyboard brush snaps from; none for a histogram or a calendar. */
  at?(i: number): WallTime;
  /** Row `i`'s time on the wall clock, which keeps the cursor on its point across a redraw; none for a histogram. */
  key?(i: number): WallTime;
  /** A line's points are bucket edges: a brush between two takes the buckets between them. */
  readonly edges?: true;
  /** Row `i`'s record, where one point is one record: the values form only, which a press reports as its `row`. */
  record?(i: number): unknown;
}
/** A label that is left out when wider than `room`, once laid out. */
export interface Placed {
  readonly text: SVGTextElement;
  readonly room: number;
}
/** An x axis's labelled cells and the marks over them. A time axis also gives `time`, where areas and the today line go. */
export interface Plot {
  readonly minor: readonly Pick<Tick, 'x' | 'width' | 'text'>[];
  readonly major: readonly Pick<Tick, 'x' | 'width' | 'text'>[];
  /** Minor labels sit at their cell's start instead of its middle: a histogram's cell is labelled by its lower edge. */
  readonly atStart?: boolean;
  readonly time?: Axis;
  /** False for a calendar, whose cells are their own frame: no rules at the ticks and no base line. */
  readonly frame?: false;
  /** More labels, such as a calendar's weekdays. */
  readonly labels?: readonly Placed[];
  marks(base: number): SVGElement[];
  /** Where point `i` of the layer's `points` is drawn, which the keyboard cursor outlines. */
  box(i: number, base: number): Box;
}

/**
 * What `chartScene` reads of a chart and its public API does not give, the values of the moment of the call:
 * the layer the chart draws now, the areas and today line, its name,
 * locale and direction, the root its CSS variables are read on, the svg whose size and name the last draw set, and the
 * base line's y, and the width of the count numbers' gutter beside the svg. By position, since names would cost `createChart` the bytes of each key.
 */
export type ChartState = readonly [
  layer: () => Layer,
  areas: readonly ChartRange[],
  today: WallTime | null,
  name: string,
  locale: string | undefined,
  rtl: boolean,
  root: HTMLElement,
  svg: SVGSVGElement,
  base: number,
  gutter: number,
];

/** Registered by `createChart`. `src/index.ts` does not export it. */
export const STATE = new WeakMap<Chart<unknown>, () => ChartState>();
