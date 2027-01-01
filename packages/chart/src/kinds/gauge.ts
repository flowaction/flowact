import { numberOf, series, type Box, type Kind, type Mark, type PlotText, type Series, type SeriesOptions, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { polar, roundedSector } from '../plot/shape.ts';
import { DEFAULT_GAUGE_MESSAGES, type GaugeMessages } from './gauge-messages.ts';

/** px, or a share of a reference length: the largest radius that fits for a radius, the ring's thickness for a corner. */
export type GaugeLength = number | `${number}%`;

export interface GaugeOptions extends SeriesOptions {
  /** The value. Null, or not a finite number, draws no value arc: the plot is empty. Outside `min` and `max` the arc stops at that end. */
  readonly value: number | null;
  /** Default 0. */
  readonly min?: number;
  /** Default 100. Greater than `min`. */
  readonly max?: number;
  /** Degrees, 0 at 12 o'clock, clockwise. Default 0. */
  readonly startAngle?: number;
  /** Degrees. Default 360. Less than `startAngle` runs counterclockwise; at most a full turn from it. */
  readonly endAngle?: number;
  /** Default `'80%'` of the largest radius that fits. */
  readonly innerRadius?: GaugeLength;
  /** Default `'100%'` of the largest radius that fits. */
  readonly outerRadius?: GaugeLength;
  /** Rounds the arcs' corners: px, or a share of the ring's thickness. At most half of it. Default 0. */
  readonly cornerRadius?: GaugeLength;
  /** The text in the middle. Default the value written by `format`. An empty text draws none. */
  readonly text?: (value: number, min: number, max: number) => string;
  readonly messages?: Partial<GaugeMessages>;
}

interface GaugeState {
  readonly spec: Spec<GaugeOptions>;
  readonly value: number | null;
  /** `value` within `min` and `max`: where the arc ends, and the meter's `aria-valuenow`. */
  readonly shown: number;
  readonly place: -1 | 0 | 1;
  readonly min: number;
  readonly max: number;
  readonly start: number;
  readonly end: number;
  readonly messages: GaugeMessages;
  readonly plot: PlotMessages;
}

/** px kept free around the gauge for the keyboard cursor's stroke. */
const PAD = 4;

const length = (v: GaugeLength, of: number): number => (typeof v === 'number' ? v : (Number(v.slice(0, -1)) / 100) * of);
const lengthOk = (v: GaugeLength): boolean => {
  const n = typeof v === 'number' ? v : v.endsWith('%') ? Number(v.slice(0, -1)) : Number.NaN;
  return Number.isFinite(n) && n >= 0;
};

/** The center and radii of `s` in `area`: the arc's bounding box, center included, fitted and centered. */
function geometry(s: GaugeState, area: Box) {
  const { start, end } = s;
  const [lo, hi] = [Math.min(start, end), Math.max(start, end)];
  const points = [[0, 0], polar(0, 0, 1, start), polar(0, 0, 1, end)];
  for (let a = Math.ceil(lo / 90) * 90; a < hi; a += 90) if (a > lo) points.push(polar(0, 0, 1, a));
  const xs = points.map((p) => p[0]!);
  const ys = points.map((p) => p[1]!);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [w, h] = [Math.max(0, area.width - 2 * PAD), Math.max(0, area.height - 2 * PAD)];
  const fit = Math.min(w / (x1 - x0), h / (y1 - y0));
  const { innerRadius = '80%', outerRadius = '100%', cornerRadius = 0 } = s.spec.options;
  const outer = length(outerRadius, fit);
  const inner = Math.min(length(innerRadius, fit), outer);
  return {
    cx: area.x + PAD + (w - fit * (x1 - x0)) / 2 - fit * x0,
    cy: area.y + PAD + (h - fit * (y1 - y0)) / 2 - fit * y0,
    inner,
    outer,
    corner: length(cornerRadius, outer - inner),
    angle: start + ((s.shown - s.min) / (s.max - s.min)) * (end - start),
  };
}

const valueText = (s: GaugeState): string => s.messages.valueText(s.spec.format(s.value!), s.place, s.spec.format(s.min), s.spec.format(s.max));

const GAUGE: Kind<GaugeOptions, GaugeState> = {
  name: 'gauge',
  coords: 'none',
  hit: 'shape',
  role: 'meter',
  prepare(specs, _rows, ctx) {
    if (specs.length > 1) throw new RangeError('a plot draws one gauge');
    return specs.map((spec) => {
      const { min = 0, max = 100, startAngle: start = 0, endAngle: end = 360, innerRadius = 0, outerRadius = 0, cornerRadius = 0 } = spec.options;
      if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) throw new RangeError(`gauge ${spec.id} needs a finite min below a finite max`);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start === end || Math.abs(end - start) > 360) throw new RangeError(`gauge ${spec.id} needs a start and end angle apart by at most 360 degrees`);
      if (![innerRadius, outerRadius, cornerRadius].every(lengthOk)) throw new RangeError(`gauge ${spec.id} needs radii of 0 or more px or %`);
      const value = numberOf(spec.options.value);
      const place = value === null || (value >= min && value <= max) ? 0 : value < min ? -1 : 1;
      const shown = value === null ? min : Math.min(max, Math.max(min, value));
      return { spec, value, shown, place, min, max, start, end, messages: { ...DEFAULT_GAUGE_MESSAGES, ...ctx.parts?.gauge, ...spec.options.messages }, plot: ctx.messages };
    });
  },
  extent: () => null,
  draw(s, f) {
    const g = geometry(s, f.area);
    const track: Mark = { kind: 'path', d: roundedSector(g.cx, g.cy, g.inner, g.outer, s.start, s.end, g.corner), fill: 'var(--fs-chart-rule,var(--fs-border,#e2e8f0))' };
    if (s.value === null || g.angle === s.start) return [track];
    return [track, { kind: 'path', d: roundedSector(g.cx, g.cy, g.inner, g.outer, s.start, g.angle, g.corner), fill: s.spec.color, item: { series: s.spec.slot, index: 0 } }];
  },
  labels(s, f): PlotText[] {
    if (s.value === null) return [];
    const text = (s.spec.options.text ?? s.spec.format)(s.value, s.min, s.max);
    if (!text) return [];
    const g = geometry(s, f.area);
    let size = Math.min(28, Math.max(11, g.inner / 2));
    // Inside the ring's hole when there is one.
    const room = 1.6 * g.inner;
    if (room > 0 && f.measure(text, size) > room) size = Math.max(11, (size * room) / f.measure(text, size));
    // A half gauge has its center on the bottom edge: the text moves up to stay inside the pad.
    const y = Math.max(f.area.y + PAD + size / 2, Math.min(g.cy, f.area.y + f.area.height - PAD - size / 2));
    return [{ kind: 'text', x: g.cx, y, text, anchor: 'middle', baseline: 'central', size, weight: 600 }];
  },
  points(s, f): SeriesPoints {
    const g = geometry(s, f.area);
    const text = (): string[] => [valueText(s), s.spec.format(s.min), s.spec.format(s.max)];
    return {
      length: s.value === null ? 0 : 1,
      head: [s.messages.value, s.messages.min, s.messages.max],
      label: () => s.spec.label,
      values: () => [s.shown, s.min, s.max],
      text,
      say: () => GAUGE.describe(s),
      box: () => ({ x: g.cx - g.outer, y: g.cy - g.outer, width: 2 * g.outer, height: 2 * g.outer }),
      shape: () => roundedSector(g.cx, g.cy, g.inner, g.outer, s.start, s.end, g.corner),
    };
  },
  legend: () => [],
  describe: (s) => s.messages.describe(s.spec.label, s.value === null ? s.plot.noValue : valueText(s), s.spec.format(s.min), s.spec.format(s.max)),
  tables(s) {
    const [value, min, max] = [valueText(s), s.spec.format(s.min), s.spec.format(s.max)];
    const rows = [
      [s.messages.value, value],
      [s.messages.min, min],
      [s.messages.max, max],
    ];
    const values = [s.value, s.min, s.max];
    return [{ caption: s.spec.label, rows: { head: [s.messages.measure, s.spec.label], length: rows.length, row: (i) => rows[i]! }, values: (i) => [rows[i]![0]!, values[i]!] }];
  },
};

/**
 * A gauge: one value as an arc over a track from `startAngle` to `endAngle`, with text in the middle. The plot's svg
 * is a `meter` whose `aria-valuenow`, `aria-valuemin`, and `aria-valuemax` are the value within its range and the range.
 * A plot holds one gauge and no other series.
 */
export const gauge = <R = unknown>(options: GaugeOptions): Series<R> => series(GAUGE, options);
