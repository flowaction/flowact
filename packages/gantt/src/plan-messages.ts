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

/** The texts of the overview strip (`GanttOptions.overview`), part of `GanttOptions.messages`. */
export interface GanttOverviewMessages {
  /** The name of the strip's slider and of its buttons as a group. */
  readonly shownRange: string;
  /** The part of the plan on the screen, from its first to its last day, or minute under two days: the slider's value, and what a zoom announces. */
  shown(from: string, to: string): string;
  readonly zoomIn: string;
  readonly zoomOut: string;
}

export const DEFAULT_OVERVIEW_MESSAGES: GanttOverviewMessages = {
  shownRange: 'Shown range',
  shown: (from, to) => `${from} to ${to}`,
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
};

/** The texts of the buttons to bars out of view (`GanttOptions.barJumps`), part of `GanttOptions.messages`. */
export interface GanttJumpMessages {
  /** A button, from the task's name and its first day. */
  jumpTo(name: string, from: string): string;
  /** What Alt+G announces once the bar is in view: the task's name, its first day and its last. */
  jumped(name: string, from: string, to: string): string;
}

export const DEFAULT_JUMP_MESSAGES: GanttJumpMessages = {
  jumpTo: (name, from) => `Go to ${name}, ${from}`,
  jumped: (name, from, to) => `${name}, ${from} to ${to}, in view`,
};
