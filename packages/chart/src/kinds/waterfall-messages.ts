/** Replaceable texts of a waterfall series. Numbers come written by the series' `format`. */
export interface WaterfallMessages {
  /** The series' part of the image's name: its label, how many steps it has, and the sum before the first and after the last. */
  describe(series: string, count: number, start: string, end: string): string;
  /** The table's column head for a step's own change. */
  readonly change: string;
  /** The table's column head for the sum after a step. */
  readonly sum: string;
  /** What moving to a step announces after its category: its change, null for a total, and the sum after it. */
  say(change: string | null, sum: string): string;
  /** Legend texts. */
  readonly rise: string;
  readonly fall: string;
  readonly total: string;
}

export const DEFAULT_WATERFALL_MESSAGES: WaterfallMessages = {
  describe: (series, count, start, end) => (count === 0 ? `${series}: no values` : `${series}: ${count} ${count === 1 ? 'step' : 'steps'}, from ${start} to ${end}`),
  change: 'Change',
  sum: 'Sum',
  say: (change, sum) => (change === null ? `total ${sum}` : `${change}, sum ${sum}`),
  rise: 'Increase',
  fall: 'Decrease',
  total: 'Total',
};
