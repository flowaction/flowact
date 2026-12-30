/** Thrown for a scale or color map input no picture can come from. `reason` names which. */
export class ScaleError extends RangeError {
  readonly reason: 'not-finite' | 'log-domain' | 'option' | 'too-many-ticks' | 'thresholds' | 'colors';
  constructor(reason: ScaleError['reason'], message: string) {
    super(message);
    this.name = 'ScaleError';
    this.reason = reason;
  }
}

/** Past this a tick list is a caller mistake (an interval far finer than the domain), not an axis. */
export const MAX_TICKS = 1000;

/** `i * m * 10^e` as the nearest double to the decimal, so 0.1 steps give 0.3, not 0.30000000000000004. */
const decimal = (i: number, m: number, e: number): number => (e >= 0 ? i * m * 10 ** e : (i * m) / 10 ** -e);

/** `v / step`, snapped to the whole number a float tail moved it off, so 0.7 is 7 steps of 0.1 and not 6.999. */
const steps = (v: number, step: number): number => {
  const q = v / step;
  return Math.abs(q - Math.round(q)) < 1e-9 ? Math.round(q) : q;
};

/** Evenly spaced values: the `i`th is `at(i)`, `i * step` written without float tails. */
interface Grid {
  readonly step: number;
  at(i: number): number;
}

/**
 * `a` and `b`, low end first. Throws `ScaleError` for an end or the span between them that is not finite
 * (`not-finite`), and for a `count` or `interval` that is not a finite number above 0 (`option`).
 */
function ends(a: number, b: number, count: number, interval: number | undefined): readonly [number, number] {
  if (!Number.isFinite(b - a)) throw new ScaleError('not-finite', `ends ${a} and ${b} do not span a finite length`);
  if (!(count > 0 && Number.isFinite(count))) throw new ScaleError('option', `tick count ${count} is not a finite number above 0`);
  if (interval !== undefined && !(interval > 0 && Number.isFinite(interval))) throw new ScaleError('option', `tick interval ${interval} is not a finite number above 0`);
  return a <= b ? [a, b] : [b, a];
}

/**
 * Multiples of `interval`, else the nice step of `[lo, hi]` (`lo < hi`, checked by `ends`): the smallest `m * 10^e`
 * with `m` of 1, 2, 5 whose multiples cover the span in at most `count` intervals, and at least 2 for a span across 0,
 * which no step covers in fewer. `countScale` in `src/axis.ts` is this rule from 0 with `count` 4 and whole steps.
 * Throws `ScaleError` (`not-finite`) when only a step past the largest double would fit.
 */
function gridOf(lo: number, hi: number, count: number, interval: number | undefined): Grid {
  if (interval !== undefined) return { step: interval, at: (i) => Number.parseFloat((i * interval).toPrecision(15)) };
  const most = Math.max(count, lo < 0 && hi > 0 ? 2 : 1);
  // From the smallest power a double holds, so a span too small for its count to divide still starts somewhere.
  for (let e = Math.max(-325, Math.floor(Math.log10((hi - lo) / most)) - 1); ; e++) {
    for (const m of [1, 2, 5]) {
      const step = decimal(1, m, e);
      if (!Number.isFinite(step)) throw new ScaleError('not-finite', `no finite step covers ${lo} to ${hi}`);
      if (Math.ceil(steps(hi, step)) - Math.floor(steps(lo, step)) <= most) return { step, at: (i) => decimal(i, m, e) };
    }
  }
}

/**
 * `[lo, hi]` widened to the grid's multiples, as `linearTicks` picks the grid. The ends may come in either order; the
 * result is low end first. Throws `ScaleError` as `ends` and `gridOf` do.
 */
export function niceLinear(a: number, b: number, count: number, interval?: number): readonly [number, number] {
  const [lo, hi] = ends(a, b, count, interval);
  if (lo === hi) return [lo, hi];
  const { step, at } = gridOf(lo, hi, count, interval);
  return [at(Math.floor(steps(lo, step))), at(Math.ceil(steps(hi, step)))];
}

/**
 * Ticks of a linear axis inside `[lo, hi]`, ends in either order, ascending: multiples of the nice step for `count`
 * intervals, or of `interval` when given. Throws `ScaleError` as `niceLinear` does, and (`too-many-ticks`) past `MAX_TICKS`.
 */
export function linearTicks(a: number, b: number, count: number, interval?: number): readonly number[] {
  const [lo, hi] = ends(a, b, count, interval);
  if (lo === hi) return [lo];
  const { step, at } = gridOf(lo, hi, count, interval);
  const first = Math.ceil(steps(lo, step));
  const n = Math.floor(steps(hi, step)) - first + 1;
  if (n > MAX_TICKS) throw new ScaleError('too-many-ticks', `${n} ticks at interval ${step} exceed ${MAX_TICKS}`);
  return Array.from({ length: Math.max(0, n) }, (_, k) => at(first + k));
}

const pow10 = (e: number): number => (e >= 0 ? 10 ** e : 1 / 10 ** -e);

/**
 * Ticks of a log axis inside `[lo, hi]` (`lo > 0`): 1, 2 and 5 times each power of ten when they fit `count`
 * intervals, else powers of ten, every `k`th one so they fit. Linear ticks when fewer than two such ticks fall inside.
 */
export function logTicks(lo: number, hi: number, count: number): readonly number[] {
  const e0 = Math.floor(Math.log10(lo));
  const e1 = Math.ceil(Math.log10(hi));
  const inside = (v: number) => v >= lo && v <= hi;
  const dense = Array.from({ length: e1 - e0 + 1 }, (_, k) => [1, 2, 5].map((m) => decimal(1, m, e0 + k))).flat().filter(inside);
  if (dense.length >= 2 && dense.length <= count + 1) return dense;
  const powers = Array.from({ length: e1 - e0 + 1 }, (_, k) => pow10(e0 + k)).filter(inside);
  if (powers.length < 2) return dense.length >= 2 ? dense : linearTicks(lo, hi, count);
  const stride = Math.ceil(powers.length / (count + 1));
  return powers.filter((_, k) => k % stride === 0);
}

/**
 * Ticks of a symlog axis inside `[lo, hi]`: 0 and plus and minus each power of ten from 1, every `k`th exponent down
 * from the largest so they fit `count` intervals. Linear ticks when the domain stays within 10 of 0 or the powers give fewer than three.
 */
export function symlogTicks(lo: number, hi: number, count: number): readonly number[] {
  const top = Math.floor(Math.log10(Math.max(Math.abs(lo), Math.abs(hi), 1)));
  if (top < 1) return linearTicks(lo, hi, count);
  for (let stride = 1; stride <= top + 1; stride++) {
    const exps = Array.from({ length: Math.floor(top / stride) + 1 }, (_, k) => top - k * stride);
    const ticks = [...exps.map((e) => -pow10(e)), 0, ...exps.map(pow10).reverse()].filter((v) => v >= lo && v <= hi);
    if (ticks.length < 3) break;
    if (ticks.length <= count + 1) return ticks;
  }
  return linearTicks(lo, hi, count);
}

/** px `fitLabels` keeps between neighbouring labels by default. */
export const LABEL_GAP = 4;

/** A tick label: where its center is drawn along the axis and how long it is there, in px. */
export interface TickLabel {
  readonly at: number;
  readonly size: number;
}

/**
 * The indices of the labels to draw so none overlap or come within `gap` px: every `k`th label from the first, for the
 * smallest such `k`, so kept labels stay evenly spaced. Labels in axis order, either direction.
 */
export function fitLabels(labels: readonly TickLabel[], gap = LABEL_GAP): readonly number[] {
  for (let k = 1; k < labels.length; k++) {
    const kept = labels.map((_, i) => i).filter((i) => i % k === 0);
    const fits = kept.every((i, n) => n === 0 || Math.abs(labels[i]!.at - labels[kept[n - 1]!]!.at) >= (labels[i]!.size + labels[kept[n - 1]!]!.size) / 2 + gap);
    if (fits) return kept;
  }
  return labels.length === 0 ? [] : [0];
}
