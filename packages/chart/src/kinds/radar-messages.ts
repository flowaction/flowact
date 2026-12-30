/** Replaceable texts of a radar series. Numbers come written by the series' `format`. */
export interface RadarMessages {
  /**
   * The series' part of the image's name: its label, how many metrics have a value, and its highest metric against
   * that metric's range, with its value and the range's high end.
   */
  describe(series: string, count: number, metric: string, value: string, max: string): string;
}

export const DEFAULT_RADAR_MESSAGES: RadarMessages = {
  describe: (series, count, metric, value, max) =>
    count === 0 ? `${series}: no values` : `${series}: ${count} ${count === 1 ? 'metric' : 'metrics'}, highest ${metric} at ${value} of ${max}`,
};
