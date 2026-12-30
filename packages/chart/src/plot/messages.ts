/** Replaceable texts of the plot container. Each kind keeps its own texts in its `messages` option. */
export interface PlotMessages {
  /** The plot's name without a `label`. */
  readonly plot: string;
  /** The image's name: the plot's name, then each shown series' part in series order, as its kind describes it. */
  summary(name: string, parts: readonly string[]): string;
  /** The image's name when no series draws a value. */
  empty(name: string): string;
  /** The text shown over an empty plot. */
  readonly emptyText: string;
  /** The image's name while `loading` is set. */
  loading(name: string): string;
  /** The text shown over the plot while `loading` is set. */
  readonly loadingText: string;
  /** The label of the button that shows the data table under the plot. */
  readonly table: string;
  /** The data table's first column head where a row is a category and the category axis has no `label`. */
  readonly category: string;
  /** A series' name without a `label`, from its place in the series list, counted from 1. */
  series(n: number): string;
  /** A wide table's column head for one of several values a series gives each category, such as a candle's start. */
  part(series: string, head: string): string;
  /** What an arrow, Home, or End key on the focused image announces: the point's series, its category or x, and its values. */
  point(series: string, label: string, values: readonly string[]): string;
  /** A table cell or announced value where a series has none. */
  readonly noValue: string;
  /** The name of the zoom slider under an x axis with `zoom`, from the axis's `label` if it has one. */
  zoom(axis: string | undefined): string;
  /** The part of a zoomed axis shown, from its first to its last value: the zoom slider's value and what `+`, `-`, and `0` announce. */
  shown(from: string, to: string): string;
  /** What Shift and an arrow, Home, or End key announce: the point, then the selection's first and last value. */
  brushed(point: string, from: string, to: string): string;
}

export const DEFAULT_PLOT_MESSAGES: PlotMessages = {
  plot: 'Chart',
  summary: (name, parts) => [name, ...parts].join('. '),
  empty: (name) => `${name}, no values`,
  emptyText: 'No data',
  loading: (name) => `${name}, loading`,
  loadingText: 'Loading…',
  table: 'Data table',
  category: 'Category',
  series: (n) => `Series ${n}`,
  part: (series, head) => `${series}: ${head}`,
  point: (series, label, values) => `${label}, ${series}: ${values.join(', ')}`,
  noValue: 'No value',
  zoom: (axis) => (axis === undefined ? 'Shown range' : `Shown range of ${axis}`),
  shown: (from, to) => `${from} to ${to}`,
  brushed: (point, from, to) => `${point}. Selected ${from} to ${to}`,
};
