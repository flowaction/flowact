/** Replaceable texts of a heatmap series. Numbers and categories come written by the series' `format` and the axes. */
export interface HeatmapMessages {
  /** The series' part of the image's name: its label, its cells, the cells with a value, and their lowest and highest value. */
  describe(series: string, cells: number, values: number, low: string, high: string): string;
  /** A cell's row head in announcements: its x and y categories. */
  cell(x: string, y: string): string;
  /** A color legend step from `low` up to `high`, and a continuous color map's range. */
  step(low: string, high: string): string;
  /** A color legend step with no low end, up to `high`. */
  below(high: string): string;
  /** A color legend step with no high end, from `low` up. */
  above(low: string): string;
}

export const DEFAULT_HEATMAP_MESSAGES: HeatmapMessages = {
  describe: (series, cells, values, low, high) =>
    values === 0 ? `${series}: ${cells} ${cells === 1 ? 'cell' : 'cells'}, no values` : `${series}: ${cells} ${cells === 1 ? 'cell' : 'cells'}, ${values} with values, lowest ${low}, highest ${high}`,
  cell: (x, y) => `${y}, ${x}`,
  step: (low, high) => `${low} to ${high}`,
  below: (high) => `Below ${high}`,
  above: (low) => `${low} and above`,
};
