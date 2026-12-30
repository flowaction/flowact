/** Replaceable texts of a scatter series. Numbers come written by the axes' `format` (x, y) and the series' `format` (z). */
export interface ScatterMessages {
  /** The series' part of the image's name: its label, how many points it draws, and its x and y ranges. */
  describe(series: string, count: number, xLow: string, xHigh: string, yLow: string, yHigh: string): string;
  /** The x column head in the table and announcements, where the x axis has no `label`. */
  readonly x: string;
  /** The y column head, where the y axis has no `label`. */
  readonly y: string;
  /** The z column head: the value a bubble's size shows. */
  readonly z: string;
  /** The `colorValue` column head. */
  readonly color: string;
  /** What moving to a point announces: the series, then each column head with the point's value. */
  point(series: string, parts: readonly (readonly [head: string, value: string])[]): string;
  /** A piecewise color map's legend step from `low` up to `high`. */
  step(low: string, high: string): string;
  /** A legend step with no low end, up to `high`. */
  below(high: string): string;
  /** A legend step with no high end, from `low` up. */
  above(low: string): string;
}

export const DEFAULT_SCATTER_MESSAGES: ScatterMessages = {
  describe: (series, count, xLow, xHigh, yLow, yHigh) =>
    count === 0 ? `${series}: no points` : `${series}: ${count} ${count === 1 ? 'point' : 'points'}, x from ${xLow} to ${xHigh}, y from ${yLow} to ${yHigh}`,
  x: 'X',
  y: 'Y',
  z: 'Size',
  color: 'Color value',
  point: (series, parts) => `${series}: ${parts.map(([head, value]) => `${head} ${value}`).join(', ')}`,
  step: (low, high) => `${low} to ${high}`,
  below: (high) => `Below ${high}`,
  above: (low) => `${low} and above`,
};
