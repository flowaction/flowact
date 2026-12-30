/**
 * How a line runs through its points, as `PathData` of `M`, `L`, and `C` only, the output scene's path grammar. Each
 * curve is a function of one run of points in px, x ascending or descending, and gives the commands after its `M`.
 */
import type { PathData } from '../plot/draw.ts';

/**
 * `linear`: straight between points. `monotoneX`: a smooth curve that never goes above or below its two points between
 * them. `natural`: a natural cubic spline through every point. `step`: flat to the middle between two points, then up
 * or down. `stepBefore`: up or down first, then flat. `stepAfter`: flat first, then up or down. Steps start at the
 * first point and end at the last.
 */
export type LineCurve = 'linear' | 'monotoneX' | 'natural' | 'step' | 'stepBefore' | 'stepAfter';

type Points = ArrayLike<number>;
type Commands = (number | 'L' | 'C')[];

function linear(xs: Points, ys: Points): Commands {
  const out: Commands = [];
  for (let i = 1; i < xs.length; i++) out.push('L', xs[i]!, ys[i]!);
  return out;
}

/** Steps whose rise sits `t` of the way from one point to the next. */
const step = (t: number) => (xs: Points, ys: Points): Commands => {
  const out: Commands = [];
  for (let i = 1; i < xs.length; i++) {
    const x = xs[i - 1]! + (xs[i]! - xs[i - 1]!) * t;
    if (t > 0) out.push('L', x, ys[i - 1]!);
    out.push('L', x, ys[i]!);
    if (t < 1) out.push('L', xs[i]!, ys[i]!);
  }
  return out;
};

/**
 * A cubic Hermite curve whose tangents follow Steffen (1990), "A simple method for monotonic interpolation in one
 * dimension": an inner tangent is at most twice the smaller slope beside it and 0 at a peak, and an end tangent is
 * (3 x slope - inner tangent) / 2. Each tangent is then 0 to 3 times its segment's slope, so no segment overshoots.
 */
function monotone(xs: Points, ys: Points): Commands {
  const n = xs.length;
  if (n < 3) return linear(xs, ys);
  const slope = (i: number): number => {
    const h = xs[i + 1]! - xs[i]!;
    return h === 0 ? 0 : (ys[i + 1]! - ys[i]!) / h;
  };
  const t = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) {
    const [h0, h1, s0, s1] = [xs[i]! - xs[i - 1]!, xs[i + 1]! - xs[i]!, slope(i - 1), slope(i)];
    const p = h0 + h1 === 0 ? 0 : (s0 * h1 + s1 * h0) / (h0 + h1);
    t[i] = (Math.sign(s0) + Math.sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p));
  }
  t[0] = (3 * slope(0) - t[1]!) / 2;
  t[n - 1] = (3 * slope(n - 2) - t[n - 2]!) / 2;
  const out: Commands = [];
  for (let i = 0; i < n - 1; i++) {
    const h = (xs[i + 1]! - xs[i]!) / 3;
    out.push('C', xs[i]! + h, ys[i]! + t[i]! * h, xs[i + 1]! - h, ys[i + 1]! - t[i + 1]! * h, xs[i + 1]!, ys[i + 1]!);
  }
  return out;
}

/**
 * The two inner control points of each segment of a natural cubic spline through `k`, one coordinate at a time with
 * one parameter step per segment: the first and second derivatives meet at every inner point and the second is 0 at
 * both ends. Solved as a tridiagonal system with the Thomas algorithm.
 */
function controls(k: Points): [Float64Array, Float64Array] {
  const n = k.length - 1;
  const [a, b, c, r] = [new Float64Array(n), new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  for (let i = 0; i < n; i++) {
    if (i === 0) [a[i], b[i], c[i], r[i]] = [0, 2, 1, k[0]! + 2 * k[1]!];
    else if (i === n - 1) [a[i], b[i], c[i], r[i]] = [2, 7, 0, 8 * k[n - 1]! + k[n]!];
    else [a[i], b[i], c[i], r[i]] = [1, 4, 1, 4 * k[i]! + 2 * k[i + 1]!];
  }
  for (let i = 1; i < n; i++) {
    const m = a[i]! / b[i - 1]!;
    b[i] = b[i]! - m * c[i - 1]!;
    r[i] = r[i]! - m * r[i - 1]!;
  }
  const p1 = new Float64Array(n);
  const p2 = new Float64Array(n);
  p1[n - 1] = r[n - 1]! / b[n - 1]!;
  for (let i = n - 2; i >= 0; i--) p1[i] = (r[i]! - c[i]! * p1[i + 1]!) / b[i]!;
  for (let i = 0; i < n - 1; i++) p2[i] = 2 * k[i + 1]! - p1[i + 1]!;
  p2[n - 1] = (k[n]! + p1[n - 1]!) / 2;
  return [p1, p2];
}

function natural(xs: Points, ys: Points): Commands {
  if (xs.length < 3) return linear(xs, ys);
  const [x1, x2] = controls(xs);
  const [y1, y2] = controls(ys);
  const out: Commands = [];
  for (let i = 0; i < xs.length - 1; i++) out.push('C', x1[i]!, y1[i]!, x2[i]!, y2[i]!, xs[i + 1]!, ys[i + 1]!);
  return out;
}

const CURVES: Readonly<Record<LineCurve, (xs: Points, ys: Points) => Commands>> = {
  linear,
  monotoneX: monotone,
  natural,
  step: step(0.5),
  stepBefore: step(0),
  stepAfter: step(1),
};

/** True for a `LineCurve` name. */
export const isCurve = (v: unknown): v is LineCurve => typeof v === 'string' && Object.hasOwn(CURVES, v);

/** The path of one run of points in px, from `M` at its first point. */
export const curvePath = (curve: LineCurve, xs: Points, ys: Points): PathData => ['M', xs[0]!, ys[0]!, ...CURVES[curve](xs, ys)];

/**
 * `d`, one run that starts with `M`, drawn from its end back to its start: an `L` to its last point, then each segment
 * reversed, a `C` with its control points swapped. An area joins its top to its base with it.
 */
export function reversed(d: PathData): PathData {
  const segments: (number | string)[][] = [];
  for (let i = 0; i < d.length; ) {
    const size = d[i] === 'C' ? 6 : 2;
    segments.push(d.slice(i, i + size + 1));
    i += size + 1;
  }
  const end = (s: readonly (number | string)[]): (number | string)[] => s.slice(-2);
  const out = ['L', ...end(segments.at(-1)!)];
  for (let j = segments.length - 1; j > 0; j--) {
    const s = segments[j]!;
    out.push(...(s[0] === 'C' ? ['C', s[3]!, s[4]!, s[1]!, s[2]!] : ['L']), ...end(segments[j - 1]!));
  }
  return out as unknown as PathData;
}
