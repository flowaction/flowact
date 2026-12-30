/** Replaceable texts of a candlestick series. Numbers come written by the series' `format`. */
export interface CandlestickMessages {
  /** The table column head of each candle value, and its name in announcements. */
  readonly start: string;
  readonly max: string;
  readonly min: string;
  readonly end: string;
  /** One value as announced: its head and its text. */
  value(head: string, text: string): string;
  /** Legend entries of the series' rising candles (end at or above start) and its falling candles. */
  rise(series: string): string;
  fall(series: string): string;
  /** The series' part of the image's name: how many candles, the first start, the last end, the lowest min, the highest max. */
  describe(series: string, count: number, first: string, last: string, low: string, high: string): string;
}

export const DEFAULT_CANDLESTICK_MESSAGES: CandlestickMessages = {
  start: 'Start',
  max: 'Max',
  min: 'Min',
  end: 'End',
  value: (head, text) => `${head} ${text}`,
  rise: (series) => `${series}, rising`,
  fall: (series) => `${series}, falling`,
  describe: (series, count, first, last, low, high) =>
    count === 0 ? `${series}: no values` : `${series}: ${count} ${count === 1 ? 'candle' : 'candles'}, first start ${first}, last end ${last}, lowest ${low}, highest ${high}`,
};
