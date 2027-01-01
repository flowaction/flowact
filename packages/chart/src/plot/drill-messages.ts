/** Replaceable texts of a plot with `plotDrill`. */
export interface DrillMessages {
  /** The name of the path to the level shown. */
  readonly path: string;
  /** The plot's name at a level under the first: its own, then the labels of the path. It names the image, the table, and an export. */
  name(plot: string, labels: readonly string[]): string;
  /** What a level announces once it shows: its label, or the plot's name on the first level, and how deep it is, from 1. */
  opened(label: string, level: number): string;
  /** What the keyboard announces at a point that opens a level, from the point's own text. */
  opens(point: string): string;
  /** The text in place of a level that did not load. */
  failed(label: string, error: unknown): string;
  /** The button that loads it again. */
  readonly retry: string;
}

export const DEFAULT_DRILL_MESSAGES: DrillMessages = {
  path: 'Levels',
  name: (plot, labels) => [plot, ...labels].join(', '),
  opened: (label, level) => `${label}, level ${level}`,
  opens: (point) => `${point}. Enter opens it`,
  failed: (label, error) => `${label} did not load: ${error instanceof Error ? error.message : String(error)}`,
  retry: 'Retry',
};
