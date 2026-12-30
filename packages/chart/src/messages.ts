/** Replaceable texts. Dates come formatted in the chart's `locale`, `hourCycle` and `calendarSystem`. */
export interface ChartMessages {
  /** The chart's name without a `label`. */
  readonly chart: string;
  /**
   * The image's name: the chart's name, a count, and the first and last time. The count is how many records have a time,
   * or for bucket data how many of the buckets the axis shows have a value; the times are the first and last record's,
   * or the first bucket's start and the last bucket's end.
   */
  summary(name: string, count: number, from: string, to: string): string;
  /** The image's name when no record has a time, or no change is of the counted field. */
  empty(name: string): string;
  /**
   * The image's name for a change list: the chart's name, the first and last day of the buckets the axis shows, and each
   * series' name and count at the end of the last of them, from the top of the stack.
   */
  changes(name: string, from: string, to: string, counts: readonly { readonly series: string; readonly count: number }[]): string;
  /**
   * The image's name for bars: the chart's name, the first and last day of the buckets the axis shows, and each series'
   * name and the sum of its entries over those buckets, from the top of the stack.
   */
  totals(name: string, from: string, to: string, counts: readonly { readonly series: string; readonly count: number }[]): string;
  /** The image's name for a histogram: the chart's name, how many durations it counts, the bin width and the axis's end. */
  durations(name: string, count: number, bin: string, to: string): string;
  /** A series' name in the legend and the image's name. */
  series(key: string): string;
  /** The today line's part of the image's name. */
  today(time: string): string;
  /**
   * A reference area's part of the image's name: its label, then its first and last day when both edges are midnight,
   * else its start and its end, which the area leaves out.
   */
  area(label: string, from: string, to: string): string;
  /** The image's name followed by the parts of the today line and the areas the axis shows, in date order. */
  marked(summary: string, parts: readonly string[]): string;
  /** The name of the range buttons' group. */
  readonly ranges: string;
  /** A calendar day's tooltip: its date and the sum of its values, or null for a day without values. */
  cell(date: string, value: string | null): string;
  /** The legend entry of a calendar's days without values. */
  readonly noValue: string;
  /** The legend entry of a calendar color level: sums above `from` up to `to`. The first level holds 0 too. */
  level(from: string, to: string): string;
  /** The name of the zoom slider's window. */
  readonly zoom: string;
  /**
   * The part of the axis shown, as the zoom slider's value and what `+` and `-` announce: its first and last day when
   * both edges are midnight, else its start and its end, which it leaves out.
   */
  shown(from: string, to: string): string;
  /** The label of the button that shows the data table under the chart. */
  readonly table: string;
  /** The data table's first column head where a row is a time, a date, or a bucket. */
  readonly time: string;
  /** The data table's first column head where a row is a histogram bin. */
  readonly duration: string;
  /** The value column head of a histogram and a calendar, which have no series. */
  readonly value: string;
  /** A bucket or a bin as a table row and a point: its first and last day, or its lower and upper edge. */
  span(from: string, to: string): string;
  /** What an arrow, Home, or End key on the focused image announces: the point's time or bin, then each series' value. */
  point(at: string, values: readonly { readonly series: string; readonly value: string }[]): string;
  /** What Shift with an arrow, Home, or End key announces: the `point` text, then the selection's first and last day, or its start and end. */
  brushed(point: string, from: string, to: string): string;
  /** A sparkline's name: how many values it draws, then its first, last, lowest and highest value. */
  trend(count: number, first: string, last: string, low: string, high: string): string;
}

export const DEFAULT_MESSAGES: Required<ChartMessages> = {
  chart: 'Chart',
  summary: (name, count, from, to) => `${name}, ${count} ${count === 1 ? 'value' : 'values'} from ${from} to ${to}`,
  empty: (name) => `${name}, no values`,
  changes: (name, from, to, counts) => `${name}, ${from} to ${to}, ending with ${counts.map(({ series, count }) => `${series} ${count}`).join(', ')}`,
  totals: (name, from, to, counts) => `${name}, ${from} to ${to}, in all ${counts.map(({ series, count }) => `${series} ${count}`).join(', ')}`,
  durations: (name, count, bin, to) => `${name}, ${count} ${count === 1 ? 'value' : 'values'} in bins of ${bin} up to ${to}`,
  series: (key) => key,
  today: (time) => `Today: ${time}`,
  area: (label, from, to) => `${label}: ${from} to ${to}`,
  marked: (summary, parts) => [summary, ...parts].join('. '),
  ranges: 'Axis range',
  cell: (date, value) => `${date}: ${value ?? 'no value'}`,
  noValue: 'No value',
  level: (from, to) => `${from}–${to}`,
  zoom: 'Shown range',
  shown: (from, to) => `${from} to ${to}`,
  table: 'Data table',
  time: 'Time',
  duration: 'Duration',
  value: 'Value',
  span: (from, to) => `${from} to ${to}`,
  point: (at, values) => [at, values.map(({ series, value }) => `${series} ${value}`).join(', ')].filter(Boolean).join(': '),
  brushed: (point, from, to) => `${point}. Selected ${from} to ${to}`,
  trend: (count, first, last, low, high) => `${count} ${count === 1 ? 'value' : 'values'}, first ${first}, last ${last}, lowest ${low}, highest ${high}`,
};
