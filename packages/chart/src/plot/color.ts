import { ScaleError } from './ticks.ts';

/**
 * Colors spread evenly from `min` to `max`, blended in Oklab as CSS `color-mix` blends by default. Values past the
 * ends take the end color. Colors are `#rgb` or `#rrggbb`, since canvas and PDF output need the blend as a color.
 */
export interface ContinuousColorMap {
  readonly type: 'continuous';
  readonly min: number;
  readonly max: number;
  /** At least two. */
  readonly colors: readonly string[];
  readonly unknown?: string;
}

/**
 * `colors[k]` for values from `thresholds[k]` up to `thresholds[k + 1]`, the last bin taking its top edge too. Values
 * outside the thresholds are unknown; `-Infinity` and `Infinity` as end thresholds cover every number.
 */
export interface PiecewiseColorMap {
  readonly type: 'piecewise';
  /** Ascending. One more than `colors`. */
  readonly thresholds: readonly number[];
  /** Any CSS color, `var()` included. */
  readonly colors: readonly string[];
  readonly unknown?: string;
}

/** `colors[k]` for `values[k]`, the colors repeating when there are fewer of them. Other values are unknown. */
export interface OrdinalColorMap<C> {
  readonly type: 'ordinal';
  readonly values: readonly C[];
  /** Any CSS color, `var()` included. At least one. */
  readonly colors: readonly string[];
  readonly unknown?: string;
}

export type ColorMap<C = unknown> = ContinuousColorMap | PiecewiseColorMap | OrdinalColorMap<C>;

/**
 * A value's color under `map`: `unknown` for NaN and values the map does not name, and undefined then when `unknown`
 * is not set, so the mark keeps its series color. Throws `ScaleError`: `colors` for a color list the map cannot use,
 * `thresholds` for thresholds out of order, `not-finite` for a continuous `min` or `max`.
 */
export function colorScale(map: ContinuousColorMap | PiecewiseColorMap): (value: number) => string | undefined;
export function colorScale<C>(map: OrdinalColorMap<C>): (value: C) => string | undefined;
export function colorScale<C>(map: ColorMap<C>): (value: never) => string | undefined {
  if (map.type === 'ordinal') {
    if (map.colors.length === 0) throw new ScaleError('colors', 'an ordinal color map needs at least one color');
    const index = new Map<C, number>();
    for (const v of map.values) if (!index.has(v)) index.set(v, index.size);
    return (value: C) => {
      const k = index.get(value);
      return k === undefined ? map.unknown : map.colors[k % map.colors.length];
    };
  }
  if (map.type === 'piecewise') {
    const { thresholds, colors } = map;
    if (colors.length === 0 || thresholds.length !== colors.length + 1) throw new ScaleError('colors', `${thresholds.length} thresholds bound ${thresholds.length - 1} bins, not ${colors.length}`);
    if (thresholds.some((t, k) => Number.isNaN(t) || (k > 0 && t <= thresholds[k - 1]!))) throw new ScaleError('thresholds', `thresholds ${thresholds.join(', ')} are not ascending`);
    const top = thresholds.at(-1)!;
    return (value: number) => {
      if (!(value >= thresholds[0]! && value <= top)) return map.unknown;
      const k = thresholds.findIndex((t) => value < t);
      return colors[k === -1 ? colors.length - 1 : k - 1];
    };
  }
  if (!Number.isFinite(map.min) || !Number.isFinite(map.max)) throw new ScaleError('not-finite', `color map ends ${map.min}, ${map.max} are not finite`);
  if (map.colors.length < 2) throw new ScaleError('colors', 'a continuous color map needs at least two colors');
  const stops = map.colors.map(oklab);
  const { min, max } = map;
  return (value: number) => {
    if (Number.isNaN(value)) return map.unknown;
    const t = max === min ? 0 : Math.min(1, Math.max(0, (value - min) / (max - min))) * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(t));
    const [a, b, f] = [stops[k]!, stops[k + 1]!, t - k];
    return hex([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
  };
}

type Lab = readonly [number, number, number];

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** sRGB to Oklab, with the matrices of the Oklab definition (https://bottosson.github.io/posts/oklab/). */
function oklab(color: string): Lab {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color);
  if (!m) throw new ScaleError('colors', `continuous color map colors are #rgb or #rrggbb, not ${color}`);
  const h = m[1]!.length === 3 ? [...m[1]!].map((d) => d + d).join('') : m[1]!;
  const [r, g, b] = [0, 2, 4].map((i) => toLinear(Number.parseInt(h.slice(i, i + 2), 16) / 255)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const mm = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * mm - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * mm + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * mm - 0.808675766 * s];
}

function hex([L, a, b]: Lab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return `#${rgb.map((c) => Math.round(Math.min(1, Math.max(0, toGamma(c))) * 255).toString(16).padStart(2, '0')).join('')}`;
}
