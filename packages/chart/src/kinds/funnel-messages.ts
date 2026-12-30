/** Replaceable texts of a funnel series. Numbers come written by the series' `format` and shares by the plot's percent format. */
export interface FunnelMessages {
  /** The series' part of the image's name: its label, how many sections have a value, and the first and last of those values. */
  describe(series: string, count: number, first: string, last: string): string;
  /** The table's column head for each section's share of the first section's value. */
  readonly share: string;
}

export const DEFAULT_FUNNEL_MESSAGES: FunnelMessages = {
  describe: (series, count, first, last) =>
    count === 0 ? `${series}: no values` : `${series}: ${count} ${count === 1 ? 'section' : 'sections'}, first ${first}, last ${last}`,
  share: 'Share of first',
};
