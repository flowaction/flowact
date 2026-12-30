/** Replaceable texts of a treemap series. Numbers come written by the series' `format`. */
export interface TreemapMessages {
  /** The series' part of the image's name: its label, how many leaves it has, their total, and the largest top-level node. */
  describe(series: string, leaves: number, total: string, largest: string): string;
  /** A node's name with the names of its ancestors, top first: its table row head and what moving to it announces. */
  trail(names: readonly string[]): string;
  /** The table's column head for each node's trail. */
  readonly path: string;
  /** A color legend step from `low` up to `high`, and a continuous color map's range. */
  step(low: string, high: string): string;
  /** A color legend step with no low end, up to `high`. */
  below(high: string): string;
  /** A color legend step with no high end, from `low` up. */
  above(low: string): string;
}

export const DEFAULT_TREEMAP_MESSAGES: TreemapMessages = {
  describe: (series, leaves, total, largest) => `${series}: ${leaves} ${leaves === 1 ? 'leaf' : 'leaves'}, total ${total}, largest ${largest}`,
  trail: (names) => names.join(' / '),
  path: 'Path',
  step: (low, high) => `${low} to ${high}`,
  below: (high) => `Below ${high}`,
  above: (low) => `${low} and above`,
};
