/**
 * The px column of a plot `width` px wide that `x` is in; an x past either end is in the end column. Column c holds
 * [c, c + 1) in `ltr` and (c, c + 1] in `rtl`, so an x on a column edge, such as a whole-px x, falls in the mirror of
 * its `ltr` column: x is `width` minus its `ltr` x there.
 */
const column = (x: number, width: number, rtl: boolean): number => Math.min(Math.max(rtl ? Math.ceil(x) - 1 : Math.floor(x), 0), width - 1);

/**
 * The points of a line drawn over `width` px, as indices into its points at `xs` (px, ascending, or descending in
 * `rtl`) with values `vs`: all of them when there are at most two per px of `width`, else in each px column the lowest
 * point and the highest, in order, so no more than `2 * width`.
 */
export function linePoints(xs: readonly number[], vs: readonly number[], width: number, rtl = false): number[] {
  if (xs.length <= 2 * width) return xs.map((_, i) => i);
  const kept: number[] = [];
  for (let i = 0; i < xs.length; ) {
    const c = column(xs[i]!, width, rtl);
    let [lo, hi] = [i, i];
    for (i++; i < xs.length && column(xs[i]!, width, rtl) === c; i++) {
      if (vs[i]! < vs[lo]!) lo = i;
      if (vs[i]! > vs[hi]!) hi = i;
    }
    kept.push(...(lo === hi ? [lo] : [Math.min(lo, hi), Math.max(lo, hi)]));
  }
  return kept;
}

/** A px column of bands: the lowest bottom and the highest top of the bands centred in it. */
export interface BandColumn {
  readonly x: number;
  readonly lo: number;
  readonly hi: number;
}

/**
 * Bands centred at `xs` (px, ascending, or descending in `rtl`), each from value `los[i]` up to `his[i]`, as px columns
 * of `width`: in each column the bands centred in it span from their lowest bottom to their highest top, which is what
 * they cover there.
 */
export function bandColumns(xs: readonly number[], los: readonly number[], his: readonly number[], width: number, rtl = false): BandColumn[] {
  const columns: { x: number; lo: number; hi: number }[] = [];
  xs.forEach((x, i) => {
    const c = column(x, width, rtl);
    const last = columns.at(-1);
    if (last?.x === c) [last.lo, last.hi] = [Math.min(last.lo, los[i]!), Math.max(last.hi, his[i]!)];
    else columns.push({ x: c, lo: los[i]!, hi: his[i]! });
  });
  return columns;
}
