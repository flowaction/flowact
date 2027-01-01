/** Replaceable texts of a range area series. Numbers come written by the series' `format`. */
export interface RangeAreaMessages {
  /** The series' part of the image's name: its label, how many ranges it draws, its lowest low, and its highest high. */
  describe(series: string, count: number, low: string, high: string): string;
  /** The table's column heads. */
  readonly low: string;
  readonly high: string;
  /** What moving to a range announces after its category or x. */
  range(low: string, high: string): string;
}

export const DEFAULT_RANGE_AREA_MESSAGES: RangeAreaMessages = {
  describe: (series, count, low, high) => (count === 0 ? `${series}: no values` : `${series}: ${count} ${count === 1 ? 'range' : 'ranges'}, lowest ${low}, highest ${high}`),
  low: 'Low',
  high: 'High',
  range: (low, high) => `${low} to ${high}`,
};
