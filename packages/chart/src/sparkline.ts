import type { FieldChange, Id } from '@flowact/data';
import { DEFAULT_MESSAGES, type ChartMessages } from './messages.ts';
import { linePoints } from './sample.ts';

/** A value at a time: `at` is a number on one time line, such as an `Instant` or a bucket's start. */
export interface SparkPoint {
  readonly at: number;
  readonly value: number;
}

export interface SparklineOptions {
  /** px, default 96. */
  readonly width?: number;
  /** px, default 20. */
  readonly height?: number;
  /** The BCP 47 locale of the numbers in the accessible name. Default: the runtime's. */
  readonly locale?: string;
  /** Only `trend` and `noValue` are read. */
  readonly messages?: Partial<ChartMessages>;
  /** `line` (default), or `bar`: a bar from 0 per value, in equal slots in list order. */
  readonly shape?: 'line' | 'bar';
  /** Fills under the line down to the lowest value. A `bar` sparkline ignores it. Default false. */
  readonly area?: boolean;
}

const SVG = 'http://www.w3.org/2000/svg';
/** Room for the line's width and the last point's dot inside the box. */
const PAD = 2;
const at2 = (n: number): number => Math.round(n * 100) / 100;

/** Throws RangeError for an `at` or `value` that is not a finite number, or an `at` before the one ahead of it. */
function check(points: readonly SparkPoint[]): void {
  points.forEach(({ at, value }, i) => {
    if (!Number.isFinite(at) || !Number.isFinite(value)) throw new RangeError(`sparkline point ${i} must have a finite at and value: ${at}, ${value}`);
    if (i > 0 && at < points[i - 1]!.at) throw new RangeError(`sparkline points must be in at order: ${at} after ${points[i - 1]!.at}`);
  });
}

/** y of `v` in a box `height` px high, `hi` at the top and `lo` at the bottom, inside the margin; one value in the middle. */
const yOf = (lo: number, hi: number, height: number) => (v: number): number => at2(hi === lo ? height / 2 : PAD + ((hi - v) / (hi - lo)) * (height - 2 * PAD));

/**
 * Where `points` (in `at` order) are drawn in a box `width` x `height` px: x by `at` from the first to the last, y by
 * value from the highest at the top to the lowest at the bottom. One time or one value sits in the middle. `rtl` runs
 * time from right to left. Only the points `linePoints` keeps are returned, at most two per px column, and the last.
 * Throws RangeError for points `check` refuses.
 */
export function sparkCoords(points: readonly SparkPoint[], width: number, height: number, rtl = false): (readonly [x: number, y: number])[] {
  check(points);
  if (points.length === 0) return [];
  let [lo, hi] = [Infinity, -Infinity];
  for (const { value } of points) [lo, hi] = [Math.min(lo, value), Math.max(hi, value)];
  const [t0, t1] = [points[0]!.at, points.at(-1)!.at];
  const xs = points.map(({ at }) => at2(t1 === t0 ? width / 2 : PAD + ((at - t0) / (t1 - t0)) * (width - 2 * PAD)));
  const vs = points.map((p) => p.value);
  const y = yOf(lo, hi, height);
  const kept = linePoints(xs, vs, width);
  // The line ends on the last value, which the last px column's lowest and highest may not be.
  if (kept.at(-1) !== points.length - 1) kept.push(points.length - 1);
  return kept.map((i) => [rtl ? at2(width - xs[i]!) : xs[i]!, y(vs[i]!)] as const);
}

/**
 * The bars of a `bar` sparkline of `points` in a box `width` x `height` px, as `[x, y, width, height]`: one per value in
 * equal slots across the box in list order (`at` only orders), from 0 to the value, the value range widened to take 0.
 * Slots narrower than 2 px draw one 1 px bar per px column instead, over its values and 0, none where all are 0.
 * `rtl` runs the slots from right to left. Throws RangeError for points `check` refuses.
 */
export function sparkBars(points: readonly SparkPoint[], width: number, height: number, rtl = false): (readonly [x: number, y: number, width: number, height: number])[] {
  check(points);
  let [lo, hi] = [0, 0];
  for (const { value } of points) [lo, hi] = [Math.min(lo, value), Math.max(hi, value)];
  const y = yOf(lo, hi, height);
  const inner = width - 2 * PAD;
  const slot = inner / points.length;
  const bar = (x: number, w: number, a: number, b: number) => {
    const top = y(Math.max(a, b));
    return [at2(rtl ? width - x - w : x), top, at2(w), at2(y(Math.min(a, b)) - top)] as const;
  };
  if (slot >= 2) return points.map(({ value }, i) => bar(PAD + (i + 0.1) * slot, 0.8 * slot, 0, value));
  const cols = new Map<number, [lo: number, hi: number]>();
  points.forEach(({ value }, i) => {
    const c = Math.floor((i + 0.5) * slot);
    const [l, h] = cols.get(c) ?? [0, 0];
    cols.set(c, [Math.min(l, value), Math.max(h, value)]);
  });
  return [...cols].filter(([, [l, h]]) => l !== h).map(([c, [l, h]]) => bar(PAD + c, 1, l, h));
}

const formats = new Map<string | undefined, Intl.NumberFormat>();
const numberFormat = (locale: string | undefined): Intl.NumberFormat => {
  let f = formats.get(locale);
  if (!f) formats.set(locale, (f = new Intl.NumberFormat(locale)));
  return f;
};

const COLOR = 'var(--fs-chart-series-1,var(--fs-chart-1,#257de0))';

/**
 * Replaces the content of `el` with a sparkline of `points`, which must be in `at` order: an SVG image of the line and
 * a dot on the last point, named by `messages.trend` (how many values, the first, the last, the lowest and the highest),
 * or `messages.noValue` without points. Time runs right to left when the computed CSS `direction` of `el` is `rtl`.
 * `options.shape` `bar` draws `sparkBars` instead, and `options.area` fills under the line. Throws RangeError for points
 * `sparkCoords` refuses.
 */
export function sparkline(el: Element, points: readonly SparkPoint[], options?: SparklineOptions): void;
/** A sparkline of `values` at their index: value `i` is the point `{ at: i, value }`. */
export function sparkline(el: Element, values: readonly number[], options?: SparklineOptions): void;
export function sparkline(el: Element, input: readonly SparkPoint[] | readonly number[], options: SparklineOptions = {}): void {
  const { width = 96, height = 20 } = options;
  const msgs = { ...DEFAULT_MESSAGES, ...options.messages };
  const points = typeof input[0] === 'number' ? (input as readonly number[]).map((value, at) => ({ at, value })) : (input as readonly SparkPoint[]);
  const doc = el.ownerDocument;
  const make = (tag: string, attrs: Record<string, string | number>): SVGElement => {
    const e = doc.createElementNS(SVG, tag);
    for (const k in attrs) e.setAttribute(k, String(attrs[k]));
    return e;
  };
  const svg = make('svg', { class: 'fs-chart-sparkline', role: 'img', width, height });
  svg.style.verticalAlign = 'middle';
  if (points.length === 0) svg.setAttribute('aria-label', msgs.noValue);
  else {
    const rtl = doc.defaultView?.getComputedStyle(el).direction === 'rtl';
    if (options.shape === 'bar') {
      const g = make('g', { fill: COLOR });
      g.append(...sparkBars(points, width, height, rtl).map(([x, y, w, h]) => make('rect', { x, y, width: w, height: h })));
      svg.append(g);
    } else {
      const xy = sparkCoords(points, width, height, rtl);
      const [cx, cy] = xy.at(-1)!;
      if (options.area) svg.append(make('polygon', { points: [...xy, [cx, height - PAD], [xy[0]![0], height - PAD]].join(' '), fill: COLOR, 'fill-opacity': 0.2 }));
      svg.append(
        make('polyline', { points: xy.join(' '), fill: 'none', stroke: COLOR, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }),
        make('circle', { cx, cy, r: PAD, fill: COLOR }),
      );
    }
    const n = numberFormat(options.locale);
    const vs = points.map((p) => p.value);
    const [lo, hi] = vs.reduce(([l, h], v) => [Math.min(l, v), Math.max(h, v)], [Infinity, -Infinity]);
    svg.setAttribute('aria-label', msgs.trend(points.length, n.format(vs[0]!), n.format(vs.at(-1)!), n.format(lo), n.format(hi)));
  }
  el.replaceChildren(svg);
}

export interface SparklineColumnOptions<R> extends SparklineOptions {
  readonly id: string;
  readonly header: string;
  /** The record's points, in `at` order, such as one entry of `historyPoints`. */
  points(record: R): readonly SparkPoint[];
}

/** A Grid column definition, without importing the grid: it fits `ColumnDef<R>` of `@flowact/grid`. */
export interface SparklineColumn<R> {
  readonly id: string;
  readonly header: string;
  /** The sparkline plus the cell's 16 px padding. With no `width` the grid widens the column to fit its header. */
  readonly minWidth: number;
  readonly type: 'number';
  /** The last point's value, or null: what sorting, the number filter and copy use. */
  value(record: R): number | null;
  render(el: HTMLElement, value: unknown, record: R): void;
}

/**
 * A Grid column that draws each record's `points` as a sparkline in its cell, at least `width` px plus the cell's 16 px
 * padding wide and as wide as its header needs. Sorting, the number filter and copy go by the last value.
 */
export function sparklineColumn<R>(options: SparklineColumnOptions<R>): SparklineColumn<R> {
  const { id, header, points } = options;
  return {
    id,
    header,
    minWidth: (options.width ?? 96) + 16,
    type: 'number',
    value: (record) => points(record).at(-1)?.value ?? null,
    render: (el, _value, record) => sparkline(el, points(record), options),
  };
}

/**
 * The points of each record in `changes` for `field`: one per change whose `after` is a finite number, at its `at`, in
 * list order. Changes to null, to another type, or that remove the record add no point. The first change's `before` is
 * not a point, as the list does not say since when the record held it.
 */
export function historyPoints(changes: readonly FieldChange[], field: string): Map<Id, SparkPoint[]> {
  const byId = new Map<Id, SparkPoint[]>();
  for (const { id, field: f, at, after } of changes) {
    if (f !== field || typeof after !== 'number' || !Number.isFinite(after)) continue;
    let points = byId.get(id);
    if (!points) byId.set(id, (points = []));
    points.push({ at, value: after });
  }
  return byId;
}
