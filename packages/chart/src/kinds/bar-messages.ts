/** Replaceable texts of a bar or range bar series. Numbers come written by the series' `format`. */
export interface BarMessages {
  /**
   * The series' part of the image's name: its label, how many bars it draws, the first bar's value and the last one's
   * (a range bar's first start and last end), and their lowest and highest value (a range bar's lowest start and highest end).
   */
  describe(series: string, count: number, first: string, last: string, low: string, high: string): string;
  /** A range bar's start column head in the table, as `PlotMessages.part(series, start)` in a wide table. */
  readonly start: string;
  /** A range bar's end column head. */
  readonly end: string;
  /** A range bar's value in announcements, from its start and end written by `format`. */
  range(start: string, end: string): string;
  /** A `colorMap` legend step from `low` up to `high`, and a continuous map's range. */
  step(low: string, high: string): string;
  /** A `colorMap` legend step with no low end, up to `high`. */
  below(high: string): string;
  /** A `colorMap` legend step with no high end, from `low` up. */
  above(low: string): string;
}

export const DEFAULT_BAR_MESSAGES: BarMessages = {
  describe: (series, count, first, last, low, high) =>
    count === 0 ? `${series}: no values` : `${series}: ${count} ${count === 1 ? 'value' : 'values'}, first ${first}, last ${last}, lowest ${low}, highest ${high}`,
  start: 'Start',
  end: 'End',
  range: (start, end) => `${start} to ${end}`,
  step: (low, high) => `${low} to ${high}`,
  below: (high) => `Below ${high}`,
  above: (low) => `${low} and above`,
};
