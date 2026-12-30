/** Replaceable texts of a pie series. Numbers come written by the series' `format` and shares by the plot's percent format. */
export interface PieMessages {
  /** The series' part of the image's name: its label, how many slices have a value, their total, and the largest slice with its share. */
  describe(series: string, count: number, total: string, largest: string, share: string): string;
  /** The table's column head for each slice's share of the total. */
  readonly share: string;
}

export const DEFAULT_PIE_MESSAGES: PieMessages = {
  describe: (series, count, total, largest, share) =>
    count === 0 ? `${series}: no values` : `${series}: ${count} ${count === 1 ? 'slice' : 'slices'}, total ${total}, largest ${largest} at ${share}`,
  share: 'Share',
};
