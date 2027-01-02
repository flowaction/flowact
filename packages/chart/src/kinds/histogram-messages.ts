/** Replaceable texts of a histogram series. Numbers come written by the axis's and the series' `format`. */
export interface HistogramMessages {
  /**
   * The series' part of the image's name: its label, how many values it counts in how many bins, the first bin's start and
   * the last one's end, and the start, end, and count of the fullest bin, the first one of several.
   */
  describe(series: string, values: number, bins: number, from: string, to: string, most: { readonly from: string; readonly to: string; readonly count: string }): string;
  /** A bin in the table and in announcements: values from `from` up to, but not including, `to`. */
  range(from: string, to: string): string;
  /** The table's first column head where the x axis has no `label`. */
  readonly bin: string;
}

export const DEFAULT_HISTOGRAM_MESSAGES: HistogramMessages = {
  describe: (series, values, bins, from, to, most) =>
    values === 0 ? `${series}: no values` : `${series}: ${values} ${values === 1 ? 'value' : 'values'} in ${bins} ${bins === 1 ? 'bin' : 'bins'} from ${from} to ${to}, most from ${most.from} to ${most.to}: ${most.count}`,
  range: (from, to) => `${from} to under ${to}`,
  bin: 'Range',
};
