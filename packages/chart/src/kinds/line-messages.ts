/** Replaceable texts of a line series. Numbers come written by the series' `format`. */
export interface LineMessages {
  /** The series' part of the image's name: its label, how many points it draws, its first and last value, and its lowest and highest. */
  describe(series: string, count: number, first: string, last: string, low: string, high: string): string;
}

export const DEFAULT_LINE_MESSAGES: LineMessages = {
  describe: (series, count, first, last, low, high) =>
    count === 0 ? `${series}: no values` : `${series}: ${count} ${count === 1 ? 'value' : 'values'}, first ${first}, last ${last}, lowest ${low}, highest ${high}`,
};
