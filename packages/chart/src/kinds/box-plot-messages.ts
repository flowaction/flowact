/** Replaceable texts of a box plot series. Numbers come written by the series' `format`. */
export interface BoxPlotMessages {
  /** The series' part of the image's name: its label, how many boxes it draws, and the lowest and the highest median. */
  describe(series: string, count: number, lowest: string, highest: string): string;
  /** The table's column heads: the ends of the whiskers, the ends of the box, the line in it, and how many outliers there are. */
  readonly low: string;
  readonly q1: string;
  readonly median: string;
  readonly q3: string;
  readonly high: string;
  readonly outliers: string;
  /** The caption of the table that lists the outliers themselves. */
  outliersOf(series: string): string;
  /** What moving to a box announces after its category. `outliers` holds each outlier's text. */
  say(box: { readonly low: string; readonly q1: string; readonly median: string; readonly q3: string; readonly high: string; readonly outliers: readonly string[] }): string;
}

/** Outliers an announcement names. Past this many it gives their count, and the table lists them. */
const NAMED = 5;

export const DEFAULT_BOX_PLOT_MESSAGES: BoxPlotMessages = {
  describe: (series, count, lowest, highest) => (count === 0 ? `${series}: no values` : count === 1 ? `${series}: 1 box, median ${lowest}` : `${series}: ${count} boxes, medians from ${lowest} to ${highest}`),
  low: 'Low',
  q1: 'First quartile',
  median: 'Median',
  q3: 'Third quartile',
  high: 'High',
  outliers: 'Outliers',
  outliersOf: (series) => `${series}: outliers`,
  say: ({ low, q1, median, q3, high, outliers }) =>
    `median ${median}, box ${q1} to ${q3}, whiskers ${low} to ${high}${outliers.length === 0 ? '' : outliers.length > NAMED ? `, ${outliers.length} outliers` : `, ${outliers.length === 1 ? 'outlier' : 'outliers'} ${outliers.join(', ')}`}`,
};
