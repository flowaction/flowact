/** What the text of one cell of a totals row is made from (`ganttTotals`). */
export interface TotalInfo {
  /** The label of the row. */
  readonly label: string;
  /** The period: its first day, or its first minute where it is shorter than a day, and its last day where it is longer. */
  readonly from: string;
  readonly to?: string;
  /** As the cell shows it. Empty for a period without a value. */
  readonly value: string;
  /** What the period needs, and how much of it is missing where the value does not reach it. */
  readonly need?: string;
  readonly short?: string;
}

/** The texts of the totals rows (`GanttOptions.totals`), part of `GanttOptions.messages`. */
export interface GanttTotalMessages {
  /** The name of the rows as a group. */
  readonly totals: string;
  /** What a screen reader says of one cell. */
  total(info: TotalInfo): string;
  /** The column titles of `ganttTotalsSheet`: the first and the last day of a period, and what a row needs. */
  readonly totalFrom: string;
  readonly totalTo: string;
  totalNeed(label: string): string;
}

export const DEFAULT_TOTAL_MESSAGES: GanttTotalMessages = {
  totals: 'Totals',
  total: (t) => `${t.label}, ${t.from}${t.to ? ` to ${t.to}` : ''}${t.value && `: ${t.value}`}${t.need ? ` of ${t.need}` : ''}${t.short ? `, ${t.short} short` : ''}`,
  totalFrom: 'From',
  totalTo: 'To',
  totalNeed: (label) => `${label}, needed`,
};
