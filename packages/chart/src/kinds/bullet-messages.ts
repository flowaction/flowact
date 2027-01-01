/** Replaceable texts of a bullet series. Numbers come written by the series' `format`. */
export interface BulletMessages {
  /** The series' part of the image's name: its label, how many bars it has, and how many of them reach their target. */
  describe(series: string, count: number, reached: number): string;
  /** The value's column head in the table, beside a target or grades. */
  readonly value: string;
  /** The target's column head in the table and its legend text. */
  readonly target: string;
  /** What moving to a bar announces after its category: its value, and its target or null without one. */
  say(value: string, target: string | null): string;
}

export const DEFAULT_BULLET_MESSAGES: BulletMessages = {
  describe: (series, count, reached) => (count === 0 ? `${series}: no values` : `${series}: ${count} ${count === 1 ? 'value' : 'values'}, ${reached} at or above target`),
  value: 'Value',
  target: 'Target',
  say: (value, target) => (target === null ? value : `${value}, target ${target}`),
};
