/** Replaceable texts of a gauge. Numbers come written by the series' `format`. */
export interface GaugeMessages {
  /** The data table's head over the names `value`, `min`, and `max`. */
  readonly measure: string;
  readonly value: string;
  readonly min: string;
  readonly max: string;
  /**
   * The value as the meter's `aria-valuetext`, its table cell, and part of its name. `place` is -1 for a value below
   * `min` and 1 for one above `max`, which the arc draws at that end; 0 inside.
   */
  valueText(value: string, place: -1 | 0 | 1, min: string, max: string): string;
  /** The gauge's part of the image's name and what moving to it announces. */
  describe(series: string, value: string, min: string, max: string): string;
}

export const DEFAULT_GAUGE_MESSAGES: GaugeMessages = {
  measure: 'Measure',
  value: 'Value',
  min: 'Minimum',
  max: 'Maximum',
  valueText: (value, place, min, max) => (place < 0 ? `${value}, below the minimum ${min}` : place > 0 ? `${value}, above the maximum ${max}` : value),
  describe: (series, value, min, max) => `${series}: ${value}, from ${min} to ${max}`,
};
