/** Replaceable texts of error bars. Numbers come written as the series writes its values; null is an end the row does not have. */
export interface ErrorBarMessages {
  /** The heads of the columns a series with error bars has: its value and the two ends. */
  readonly value: string;
  readonly low: string;
  readonly high: string;
  /** What moving to a point announces: what the series says of it, then the ends. */
  say(point: string, low: string | null, high: string | null): string;
}

export const DEFAULT_ERROR_BAR_MESSAGES: ErrorBarMessages = {
  value: 'Value',
  low: 'Low',
  high: 'High',
  say: (point, low, high) => (low !== null && high !== null ? `${point}, from ${low} to ${high}` : low !== null ? `${point}, low ${low}` : high !== null ? `${point}, high ${high}` : point),
};
