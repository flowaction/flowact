/**
 * How stacked values sit on the value axis. `none`: each series starts where the one below it ends, from 0, so a
 * negative value steps back down. `diverging`: positive values stack up from 0 and negative values down from 0.
 * `expand`: `diverging` divided by the sum of magnitudes, so each category spans 1 in all.
 */
export type StackOffset = 'none' | 'expand' | 'diverging';

/**
 * Which series goes at the bottom. `none`: given order. `reverse`: the last one. `appearance`: the one whose largest
 * value comes first. `ascending`: the one with the smallest sum. `descending`: the one with the largest sum. Ties keep
 * the given order.
 */
export type StackOrder = 'none' | 'reverse' | 'appearance' | 'ascending' | 'descending';

export interface StackOptions {
  /** Default `none`. */
  readonly offset?: StackOffset;
  /** Default `none`. */
  readonly order?: StackOrder;
}

export interface Stacked {
  /** Series indices from the bottom of the stack up. */
  readonly order: readonly number[];
  /** `bands[s][i]`: the `[from, to]` series `s` covers at category `i`, `to - from` being its value (its share under `expand`). */
  readonly bands: readonly (readonly (readonly [number, number])[])[];
}

const valueAt = (series: readonly number[], i: number): number => {
  const v = series[i];
  return v !== undefined && Number.isFinite(v) ? v : 0;
};
const sum = (series: readonly number[]): number => series.reduce((total, _, i) => total + valueAt(series, i), 0);
const peakIndex = (series: readonly number[]): number => series.reduce((best, _, i) => (valueAt(series, i) > valueAt(series, best) ? i : best), 0);

const ORDERS: Readonly<Record<StackOrder, (series: readonly (readonly number[])[]) => number[]>> = {
  none: (series) => series.map((_, s) => s),
  reverse: (series) => series.map((_, s) => s).reverse(),
  appearance: (series) => series.map((_, s) => s).sort((a, b) => peakIndex(series[a]!) - peakIndex(series[b]!)),
  ascending: (series) => series.map((_, s) => s).sort((a, b) => sum(series[a]!) - sum(series[b]!)),
  descending: (series) => series.map((_, s) => s).sort((a, b) => sum(series[b]!) - sum(series[a]!)),
};

/**
 * Stacks `series[s][i]`, the value of series `s` at category `i`. A missing or non-finite value counts as 0 and gets a
 * band of no height where the stack below ends: on top of the positive values below it under `diverging` and `expand`. Series shorter than the longest count as 0 past their end.
 */
export function stack(series: readonly (readonly number[])[], options: StackOptions = {}): Stacked {
  const offset = options.offset ?? 'none';
  const order = ORDERS[options.order ?? 'none'](series);
  const length = Math.max(0, ...series.map((s) => s.length));
  const bands = series.map(() => new Array<readonly [number, number]>(length));
  for (let i = 0; i < length; i++) {
    let up = 0;
    let down = 0;
    let magnitude = 0;
    for (const s of order) magnitude += Math.abs(valueAt(series[s]!, i));
    const scale = offset === 'expand' && magnitude > 0 ? 1 / magnitude : 1;
    for (const s of order) {
      const v = valueAt(series[s]!, i) * scale;
      if (offset !== 'none' && v === 0) bands[s]![i] = [up, up];
      else if (offset === 'none' || v > 0) {
        bands[s]![i] = [up, up + v];
        up += v;
      } else {
        bands[s]![i] = [down, down + v];
        down += v;
      }
    }
  }
  return { order, bands };
}
