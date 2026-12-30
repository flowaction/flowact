import type { TimeValue, WallTime } from '@flowact/time';
import { axisOf, type AxisOptions, type Tick } from '../axis.ts';
import { linearTicks, logTicks, niceLinear, ScaleError, symlogTicks } from './ticks.ts';

export { ScaleError } from './ticks.ts';

/** Where a scale draws, in px: domain start maps to `start`. A range from high to low reverses the axis, as y does. */
export type Range = readonly [start: number, end: number];

/** px per tick interval the default `tickCount` allows. */
const PX_PER_TICK = 50;
const defaultCount = (range: Range): number => Math.max(1, Math.floor(Math.abs(range[1] - range[0]) / PX_PER_TICK));

const checkRange = (range: Range): void => {
  if (!range.every(Number.isFinite)) throw new ScaleError('not-finite', `range ${range.join(', ')} is not finite`);
};

/** Within `[0, 1]` along `range`, and back. A zero-length range maps every value to its one px and back to `t = 0`. */
const along = (range: Range, t: number): number => range[0] + t * (range[1] - range[0]);
const fraction = (range: Range, px: number): number => (range[1] === range[0] ? 0 : (px - range[0]) / (range[1] - range[0]));

export type NumberScaleType = 'linear' | 'log' | 'symlog' | 'sqrt';

interface NumberScaleBase {
  /** The data's lowest and highest value, either order. */
  readonly domain: readonly [number, number];
  readonly range: Range;
  /** `nice` widens the domain to the outer ticks, `strict` keeps the data's ends. Default `nice`. */
  readonly domainLimit?: 'nice' | 'strict';
  /** At most this many intervals between ticks, at least 1. Default one per 50 px of range. */
  readonly tickCount?: number;
}

export type NumberScaleOptions =
  | (NumberScaleBase & {
      readonly type?: 'linear' | 'sqrt';
      /** Ticks at multiples of this instead of the nice step from `tickCount`. */
      readonly tickInterval?: number;
    })
  | (NumberScaleBase & { readonly type: 'log' | 'symlog' });

export interface NumberScale {
  readonly type: NumberScaleType;
  /** Low to high, after `domainLimit`. */
  readonly domain: readonly [number, number];
  readonly range: Range;
  /** Low to high, inside the domain. */
  readonly ticks: readonly number[];
  /** px of `value`. Not clamped. NaN for NaN, and under `log` for values of 0 or less. */
  map(value: number): number;
  /** The value at `px`: `map`'s inverse. */
  invert(px: number): number;
}

interface Kind {
  /** Into the space where the scale is linear, and back. */
  to(v: number): number;
  from(y: number): number;
  nice(lo: number, hi: number, count: number, interval?: number): readonly [number, number];
  ticks(lo: number, hi: number, count: number, interval?: number): readonly number[];
  /** The domain drawn for data of one value `v`. */
  around(v: number): readonly [number, number];
}

const pow10 = (e: number): number => (e >= 0 ? 10 ** e : 1 / 10 ** -e);
const aroundValue = (v: number): readonly [number, number] => (v === 0 ? [-1, 1] : [v - Math.abs(v) / 2, v + Math.abs(v) / 2]);
/** `x` out to the power of ten past it, keeping its sign; 1 for magnitudes under 1. */
const outToPower = (x: number): number => (x === 0 ? 0 : Math.sign(x) * pow10(Math.max(0, Math.ceil(Math.log10(Math.abs(x))))));

const KINDS: Readonly<Record<NumberScaleType, Kind>> = {
  linear: { to: (v) => v, from: (y) => y, nice: niceLinear, ticks: linearTicks, around: aroundValue },
  sqrt: {
    to: (v) => Math.sign(v) * Math.sqrt(Math.abs(v)),
    from: (y) => Math.sign(y) * y * y,
    nice: niceLinear,
    ticks: linearTicks,
    around: aroundValue,
  },
  log: {
    to: (v) => (v > 0 ? Math.log10(v) : Number.NaN),
    from: (y) => 10 ** y,
    nice: (lo, hi) => [pow10(Math.floor(Math.log10(lo))), pow10(Math.ceil(Math.log10(hi)))],
    ticks: logTicks,
    around: (v) => [v / 10, v * 10],
  },
  symlog: {
    to: (v) => Math.sign(v) * Math.log1p(Math.abs(v)),
    from: (y) => Math.sign(y) * Math.expm1(Math.abs(y)),
    nice: (lo, hi, count) => (Math.max(-lo, hi) < 10 ? niceLinear(lo, hi, count) : [outToPower(lo), outToPower(hi)]),
    ticks: symlogTicks,
    around: aroundValue,
  },
};

/** Into the space where a number scale of `type` draws evenly, and back. */
export const scaleSpace = (type: NumberScaleType): Pick<Kind, 'to' | 'from'> => KINDS[type];

/**
 * A continuous scale. `symlog` is `sign(v) * ln(1 + |v|)`, so it passes 0 and takes negative values; `sqrt` is the
 * signed square root. Throws `ScaleError`: `not-finite` for a non-finite domain or range, `log-domain` for a `log`
 * domain that touches or crosses 0, `option` for a `tickInterval` not above 0. A `tickCount` below 1 or not finite is 1.
 */
export function numberScale(options: NumberScaleOptions): NumberScale {
  const type = options.type ?? 'linear';
  const kind = KINDS[type];
  const { range } = options;
  checkRange(range);
  if (!options.domain.every(Number.isFinite)) throw new ScaleError('not-finite', `domain ${options.domain.join(', ')} is not finite`);
  let lo = Math.min(...options.domain);
  let hi = Math.max(...options.domain);
  if (type === 'log' && lo <= 0) throw new ScaleError('log-domain', `a log scale takes only values above 0, not ${lo}`);
  if (lo === hi) [lo, hi] = kind.around(lo);
  const wanted = Math.floor(options.tickCount ?? defaultCount(range));
  const count = wanted >= 1 && Number.isFinite(wanted) ? wanted : 1;
  const interval = 'tickInterval' in options ? options.tickInterval : undefined;
  if (interval !== undefined && !(interval > 0 && Number.isFinite(interval))) throw new ScaleError('option', `tick interval ${interval} is not a finite number above 0`);
  if (options.domainLimit !== 'strict') [lo, hi] = kind.nice(lo, hi, count, interval);
  const y0 = kind.to(lo);
  const span = kind.to(hi) - y0;
  return {
    type,
    domain: [lo, hi],
    range,
    ticks: kind.ticks(lo, hi, count, interval),
    map: (value) => along(range, (kind.to(value) - y0) / span),
    invert: (px) => kind.from(y0 + fraction(range, px) * span),
  };
}

export interface BandScaleOptions<C> {
  /** Categories in drawing order. A repeated category keeps its first place. */
  readonly domain: readonly C[];
  readonly range: Range;
  /** The gap between bands and at both ends, as a share of one category's step, in `[0, 1)`. Default 0.2. */
  readonly gap?: number;
}

export interface BandScale<C> {
  readonly type: 'band';
  readonly domain: readonly C[];
  readonly range: Range;
  /** px from one category's start to the next, signed with the range. */
  readonly step: number;
  /** px width of each band, at least 0. */
  readonly bandwidth: number;
  /** The gap as a share of `step`, as given. */
  readonly gap: number;
  /** The lower px edge of `category`'s band, or undefined for a category not in the domain. */
  map(category: C): number | undefined;
  /** The category whose step holds `px`, the nearest end one past the ends. Undefined for an empty domain or NaN. */
  invert(px: number): C | undefined;
}

const indexer = <C>(domain: readonly C[]): { readonly domain: readonly C[]; readonly index: ReadonlyMap<C, number> } => {
  const index = new Map<C, number>();
  for (const c of domain) if (!index.has(c)) index.set(c, index.size);
  return { domain: [...index.keys()], index };
};

const nearest = <C>(domain: readonly C[], u: number): C | undefined =>
  Number.isNaN(u) || domain.length === 0 ? undefined : domain[Math.min(domain.length - 1, Math.max(0, Math.floor(u)))];

/**
 * Categories as equal bands: one gap between neighbouring bands and one more before the first and after the last.
 * Throws `ScaleError` (`option`) for a `gap` outside `[0, 1)`.
 */
export function bandScale<C>(options: BandScaleOptions<C>): BandScale<C> {
  checkRange(options.range);
  const { range } = options;
  const gap = options.gap ?? 0.2;
  if (!(gap >= 0 && gap < 1)) throw new ScaleError('option', `band gap ${gap} is not in [0, 1)`);
  const { domain, index } = indexer(options.domain);
  const n = domain.length;
  const step = n === 0 ? 0 : (range[1] - range[0]) / (n + gap);
  const bandwidth = Math.abs(step) * (1 - gap);
  return {
    type: 'band',
    domain,
    range,
    step,
    bandwidth,
    gap,
    map: (category) => {
      const i = index.get(category);
      if (i === undefined) return undefined;
      const start = range[0] + step * (i + gap);
      return Math.min(start, start + step * (1 - gap));
    },
    invert: (px) => nearest(domain, (px - range[0]) / step - gap / 2),
  };
}

export interface PointScaleOptions<C> {
  readonly domain: readonly C[];
  readonly range: Range;
  /** Space before the first and after the last point, as a share of the step between points. Default 0. */
  readonly padding?: number;
}

export interface PointScale<C> {
  readonly type: 'point';
  readonly domain: readonly C[];
  readonly range: Range;
  readonly step: number;
  /** px of `category`'s point, or undefined for a category not in the domain. One category sits mid-range. */
  map(category: C): number | undefined;
  /** The category nearest `px`. Undefined for an empty domain or NaN. */
  invert(px: number): C | undefined;
}

/** Categories as evenly spaced points. Throws `ScaleError` (`option`) for a negative or non-finite `padding`. */
export function pointScale<C>(options: PointScaleOptions<C>): PointScale<C> {
  checkRange(options.range);
  const { range } = options;
  const padding = options.padding ?? 0;
  if (!(padding >= 0 && Number.isFinite(padding))) throw new ScaleError('option', `point padding ${padding} is not a finite number of at least 0`);
  const { domain, index } = indexer(options.domain);
  const n = domain.length;
  const step = n === 0 || (n === 1 && padding === 0) ? 0 : (range[1] - range[0]) / (n - 1 + 2 * padding);
  const at = (i: number) => (step === 0 ? along(range, 0.5) : range[0] + step * (padding + i));
  return {
    type: 'point',
    domain,
    range,
    step,
    map: (category) => {
      const i = index.get(category);
      return i === undefined ? undefined : at(i);
    },
    invert: (px) => nearest(domain, step === 0 ? 0 : (px - range[0]) / step - padding + 0.5),
  };
}

/** A run of neighbouring categories with the same parent key: one cell of a grouped band axis's outer row. */
export interface BandGroup<K> {
  readonly key: K;
  /** Index of the first and last category in the run. */
  readonly first: number;
  readonly last: number;
  /** px edges of the run's steps, in range direction, so cells tile the range between the end gaps. */
  readonly start: number;
  readonly end: number;
}

/**
 * The outer row of a grouped band axis: neighbouring categories whose `keyOf` is the same (`Object.is`) form one cell.
 * A category key such as `['2026', 'Q1']` gives the year row with `keyOf: (c) => c[0]`; more rows are more calls.
 */
export function bandGroups<C, K>(scale: BandScale<C>, keyOf: (category: C) => K): readonly BandGroup<K>[] {
  const { range, step, gap } = scale;
  const edge = (i: number) => range[0] + step * (i + gap / 2);
  const groups: BandGroup<K>[] = [];
  scale.domain.forEach((c, i) => {
    const key = keyOf(c);
    const last = groups.at(-1);
    if (last && Object.is(last.key, key)) groups[groups.length - 1] = { ...last, last: i, end: edge(i + 1) };
    else groups.push({ key, first: i, last: i, start: edge(i), end: edge(i + 1) });
  });
  return groups;
}

export interface TimeScaleOptions extends Omit<AxisOptions, 'direction'> {
  /** A high-to-low range runs time right to left, as `direction: 'rtl'` does on the time axis. */
  readonly range: Range;
  /** The span drawn, replacing the whole days the values cover. */
  readonly domain?: { readonly from: WallTime; readonly to: WallTime };
}

export interface TimeScale {
  readonly type: 'time';
  readonly domain: { readonly from: WallTime; readonly to: WallTime };
  readonly range: Range;
  /** The time axis's labelled cells, `x` moved into the range. In date order. */
  readonly ticks: readonly Tick[];
  /** The row under `ticks` naming the date they leave out. Empty when `ticks` are years. */
  readonly major: readonly Tick[];
  map(wall: WallTime): number;
  invert(px: number): WallTime;
}

/**
 * A wall-clock time scale: the chart time axis (`axisOf`) placed on `range`. Values are walls in the chart's zone, so
 * a utc scale is this scale over values read in zone `UTC`. Undefined for no values and no domain, or an empty range.
 */
export function timeScale(values: readonly TimeValue[], options: TimeScaleOptions): TimeScale | undefined {
  const { range, domain, ...axisOptions } = options;
  checkRange(range);
  const left = Math.min(...range);
  const axis = axisOf(values, Math.abs(range[1] - range[0]), { ...axisOptions, direction: range[1] < range[0] ? 'rtl' : 'ltr' }, domain);
  if (!axis) return undefined;
  const shift = (ticks: readonly Tick[]): readonly Tick[] => ticks.map((t) => ({ ...t, x: t.x + left }));
  return {
    type: 'time',
    domain: { from: axis.from, to: axis.to },
    range,
    ticks: shift(axis.minor),
    major: shift(axis.major),
    map: (wall) => axis.x(wall) + left,
    invert: (px) => axis.time(px - left),
  };
}
