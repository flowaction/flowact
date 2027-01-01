import { numberOf, numeric, numericScale, read, series, type AxisInfo, type Box, type Field, type Frame, type Kind, type Mark, type PathData, type PlotText, type PolarOptions, type Series, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { POLAR } from '../plot/polar.ts';
import { marker, polar, type MarkerShape } from '../plot/shape.ts';
import { fitLabels, niceLinear } from '../plot/ticks.ts';
import { DEFAULT_RADAR_MESSAGES, type RadarMessages } from './radar-messages.ts';

export interface RadarOptions<R> extends PolarOptions {
  /** Each metric's value, read from the metric's row: the row whose rotation axis category is the metric. A value that is not a finite number is empty. */
  readonly value: Field<R, number>;
  /** The low end of each metric's range: one number for all, or a field of the metric's row. Default 0, or the metric's lowest value below 0. */
  readonly min?: number | Field<R, number>;
  /** The high end of each metric's range: one number for all, or a field of the metric's row. Default the metric's highest value, widened to a round number. */
  readonly max?: number | Field<R, number>;
  /** Fills the polygon, see-through. Default false. */
  readonly fill?: boolean;
  /** Marks on the metrics' values. Default true. */
  readonly marks?: boolean;
  /** The marks' shape. Default by the series' place in the list: circle, square, diamond, cross, star, triangle, and again. */
  readonly shape?: MarkerShape;
  /** Writes each metric's range values at the radius axis ticks along its spoke. Default false. */
  readonly ticks?: boolean;
  readonly messages?: Partial<RadarMessages>;
}

type Row = Record<string, unknown>;

interface RadarSeries {
  readonly spec: Spec<RadarOptions<Row>>;
  readonly rotation: AxisInfo;
  readonly radius: AxisInfo;
  /** Each metric's value, by rotation category index; NaN for none. */
  readonly values: Float64Array;
  /** Each metric's row in the plot's `dataset`, -1 for a metric no row names, which is never a point. */
  readonly rows: Int32Array;
  /** The metrics with a value, in category order: the series' points. */
  readonly at: Int32Array;
  /** Each metric's range, shared by every radar series on the rotation axis. */
  readonly lo: Float64Array;
  readonly hi: Float64Array;
  /** The radar series on this rotation axis, in series order: the first that sets `ticks` writes the range values. */
  readonly group: readonly RadarSeries[];
  /** Every radar series of the plot: the last one draws all outlines and marks, above every fill. */
  readonly all: readonly RadarSeries[];
  readonly shape: MarkerShape;
  readonly messages: RadarMessages;
  readonly plot: PlotMessages;
}

const SHAPES: readonly MarkerShape[] = ['circle', 'square', 'diamond', 'cross', 'star', 'triangle'];
const MARK = 7;
const STROKE = 2;
const FILL_OPACITY = 0.2;
/** Tick intervals a default range end is made round for. */
const NICE = 5;
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#ffffff))';
const TEXT = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';
const TICK_SIZE = 10;
const LINE = 12;
const GAP = 4;
/** A spoke whose counter-clockwise side points more sideways than this writes its range values beside it. */
const SIDE = 0.3;

/** Metric `c`'s value as a share of its range, 0 at the low end and 1 at the high end, clamped. */
function share(s: RadarSeries, c: number): number {
  const [lo, hi] = [s.lo[c]!, s.hi[c]!];
  return hi > lo ? Math.min(1, Math.max(0, (s.values[c]! - lo) / (hi - lo))) : 0;
}

/** The svg px of metric `c` at share `t` of its range: its category's angle, and `t` across the radius axis domain. */
function placer(s: RadarSeries, f: Frame): { at: (c: number, t: number) => [number, number]; angle: (c: number) => number; domain: readonly [number, number]; map: (u: number) => number; ticks: readonly number[] } {
  const [a, r] = [f.rotation(s.rotation.id), f.radius(s.radius.id)];
  if ((a.type !== 'band' && a.type !== 'point') || !numericScale(r)) throw new TypeError('radar axes changed after prepare');
  const [d0, d1] = r.domain;
  const angle = (c: number): number => a.map(s.rotation.categories[c]!)! + (a.type === 'band' ? a.bandwidth / 2 : 0);
  return { at: (c, t) => polar(f.center.x, f.center.y, r.map(d0 + t * (d1 - d0)), angle(c)), angle, domain: r.domain, map: (u) => r.map(u), ticks: r.ticks };
}

/** The outline through the series' values, closed, and its marks; one value alone draws its mark only. */
function strokesOf(s: RadarSeries, f: Frame): Mark[] {
  const { at } = placer(s, f);
  const points = Array.from(s.at, (c) => at(c, share(s, c)));
  const marks: Mark[] = points.length > 1 ? [{ kind: 'path', d: outline(points), stroke: s.spec.color, strokeWidth: STROKE }] : [];
  if (s.spec.options.marks === false && points.length > 1) return marks;
  points.forEach(([x, y], index) => marks.push({ kind: 'path', d: marker(s.shape, x, y, MARK), fill: SURFACE, stroke: s.spec.color, strokeWidth: 1.5, item: { series: s.spec.slot, index } }));
  return marks;
}

const outline = (points: readonly (readonly [number, number])[]): PathData => [...points.flatMap(([x, y], i) => [i === 0 ? 'M' : 'L', x, y] as const), 'Z'];

/** A number range end of metric row `row`: the number itself, or the field's value there. */
function bound(given: number | Field<Row, number> | undefined, row: Row | undefined, r: number): number | null {
  if (given === undefined) return null;
  if (typeof given === 'number') return given;
  return row === undefined ? null : numberOf(read(given, row, r));
}

const RADAR: Kind<RadarOptions<Row>, RadarSeries> = {
  name: 'radar',
  coords: POLAR,
  hit: 'nearest',
  prepare(specs, rows, ctx) {
    const metricRows = new Map<string, Int32Array>();
    const read1 = specs.map((spec) => {
      const { options } = spec;
      const rotation = ctx.axis('rotation', options.rotation);
      const radius = ctx.axis('radius', options.radius);
      if (rotation.scale !== 'band' && rotation.scale !== 'point') throw new RangeError(`radar ${spec.id} needs a band or point rotation axis`);
      if (!numeric(radius.scale)) throw new RangeError(`radar ${spec.id} needs a number radius axis`);
      for (const k of ['min', 'max'] as const) {
        const v = options[k];
        if (typeof v === 'number' && !Number.isFinite(v)) throw new RangeError(`radar ${spec.id} ${k} is not finite: ${v}`);
      }
      let from = metricRows.get(rotation.id);
      if (!from) {
        from = new Int32Array(rotation.categories.length).fill(-1);
        for (let i = 0; i < rows.length; i++) {
          const c = rotation.category(i);
          if (c < 0) continue;
          if (from[c] !== -1) throw new RangeError(`radar ${spec.id} has two rows for metric ${rotation.text(rotation.categories[c]!)}`);
          from[c] = i;
        }
        metricRows.set(rotation.id, from);
      }
      const row = (c: number): Row | undefined => (from[c]! < 0 ? undefined : (rows[from[c]!] as Row));
      const values = Float64Array.from(from, (r, c) => (r < 0 ? Number.NaN : (numberOf(read(options.value, row(c)!, r)) ?? Number.NaN)));
      const mins = Array.from(from, (r, c) => bound(options.min, row(c), r));
      const maxes = Array.from(from, (r, c) => bound(options.max, row(c), r));
      return { spec, rotation, radius, values, rows: from, mins, maxes };
    });
    const all: RadarSeries[] = [];
    const groups = new Map<string, RadarSeries[]>();
    const ranges = new Map<string, { lo: Float64Array; hi: Float64Array }>();
    for (const s of read1) {
      const id = s.rotation.id;
      if (!ranges.has(id)) {
        const members = read1.filter((o) => o.rotation.id === id);
        const n = s.rotation.categories.length;
        const [lo, hi] = [new Float64Array(n), new Float64Array(n)];
        for (let c = 0; c < n; c++) {
          const given = (list: (number | null)[][]): number[] => list.map((l) => l[c]!).filter((v): v is number => v !== null);
          const [mins, maxes] = [given(members.map((o) => o.mins)), given(members.map((o) => o.maxes))];
          const values = members.map((o) => o.values[c]!).filter((v) => !Number.isNaN(v));
          const low = mins.length > 0 ? Math.min(...mins) : Math.min(0, ...values);
          const high = maxes.length > 0 ? Math.max(...maxes) : Math.max(low, ...values);
          if (low > high) throw new RangeError(`radar metric ${s.rotation.text(s.rotation.categories[c]!)} has min ${low} above max ${high}`);
          const [niceLo, niceHi] = niceLinear(low, high, NICE);
          [lo[c], hi[c]] = [mins.length > 0 ? low : niceLo, maxes.length > 0 ? high : niceHi];
        }
        ranges.set(id, { lo, hi });
        groups.set(id, []);
      }
      const group = groups.get(id)!;
      const at = Int32Array.from(s.values.keys()).filter((c) => !Number.isNaN(s.values[c]!));
      const r: RadarSeries = {
        spec: s.spec,
        rotation: s.rotation,
        radius: s.radius,
        values: s.values,
        rows: s.rows,
        at,
        ...ranges.get(id)!,
        group,
        all,
        shape: s.spec.options.shape ?? SHAPES[s.spec.slot % SHAPES.length]!,
        messages: { ...DEFAULT_RADAR_MESSAGES, ...ctx.parts?.radar, ...s.spec.options.messages },
        plot: ctx.messages,
      };
      group.push(r);
      all.push(r);
    }
    return all;
  },
  extent: (s, dir) => (dir === 'radius' && s.at.length > 0 ? { min: 0, max: 1 } : null),
  draw(s, f) {
    const { at } = placer(s, f);
    const fill: Mark[] = s.spec.options.fill && s.at.length > 2 ? [{ kind: 'path', d: outline(Array.from(s.at, (c) => at(c, share(s, c)))), fill: s.spec.color, opacity: FILL_OPACITY }] : [];
    return [...fill, ...(s.all.at(-1) === s ? s.all.flatMap((o) => strokesOf(o, f)) : [])];
  },
  labels(s, f) {
    if (s.group.find((o) => o.spec.options.ticks) !== s) return [];
    const p = placer(s, f);
    const [d0, d1] = p.domain;
    const outer = p.map(d1);
    // Not at the center, and not on the outer circle, where the metric's own label sits.
    const ticks = d1 > d0 ? p.ticks.filter((u) => p.map(u) >= 0.5 && p.map(u) < outer - 0.5) : [];
    /** The boxes of the marks drawn on spoke `c`, with a gap round each, which a range value stays off. */
    const marked = (c: number): Box[] =>
      s.group.flatMap((o) => {
        if (o.spec.options.marks === false || Number.isNaN(o.values[c]!)) return [];
        const [x, y] = p.at(c, share(o, c));
        return [{ x: x - MARK / 2 - GAP, y: y - MARK / 2 - GAP, width: MARK + 2 * GAP, height: MARK + 2 * GAP }];
      });
    return s.rotation.categories.flatMap((_, c): PlotText[] => {
      const theta = (p.angle(c) * Math.PI) / 180;
      const [nx, ny] = [-Math.cos(theta), -Math.sin(theta)];
      const anchor = nx < -SIDE ? 'end' : nx > SIDE ? 'start' : 'middle';
      const off = GAP + (anchor === 'middle' ? LINE / 2 : 0);
      const marks = marked(c);
      const placed = ticks.map((u) => {
        const text = s.spec.format(s.lo[c]! + ((u - d0) / (d1 - d0)) * (s.hi[c]! - s.lo[c]!));
        const w = f.measure(text, TICK_SIZE);
        const [left, right] = anchor === 'start' ? [0, w] : anchor === 'end' ? [-w, 0] : [-w / 2, w / 2];
        const at = (r: number): [number, number] => {
          const [x, y] = polar(f.center.x, f.center.y, r, p.angle(c));
          return [x + nx * off, y + ny * off];
        };
        /** How far the text's farthest corner reaches past the outer circle, beyond which the spoke's label sits. */
        const past = (r: number): number => {
          const [x, y] = at(r);
          const corners = [left, right].flatMap((dx) => [-LINE / 2, LINE / 2].map((dy) => Math.hypot(x + dx - f.center.x, y + dy - f.center.y)));
          return Math.max(...corners) - outer;
        };
        // Moved in along the spoke until the text is inside the circle: a step in reaches the corner by at most as much.
        let r = p.map(u);
        for (let n = 0; n < 4 && past(r) > 0; n++) r = Math.max(0, r - past(r));
        const [x, y] = at(r);
        const clear = marks.every((m) => x + right <= m.x || x + left >= m.x + m.width || y + LINE / 2 <= m.y || y - LINE / 2 >= m.y + m.height);
        return { r, w, clear, text: { kind: 'text', x, y, text, anchor, baseline: 'central', size: TICK_SIZE, fill: TEXT, halo: true } as PlotText };
      });
      // A value on a mark would hide it: it is left out, as the table and the tooltip give it.
      const free = placed.filter((t) => t.clear);
      return fitLabels(free.map((t) => ({ at: t.r, size: Math.abs(Math.sin(theta)) * t.w + Math.abs(Math.cos(theta)) * LINE }))).map((k) => free[k]!.text);
    });
  },
  points(s, f): SeriesPoints {
    const { at } = placer(s, f);
    const { spec, rotation } = s;
    const label = (i: number): string => rotation.text(rotation.categories[s.at[i]!]!);
    const text = (i: number): string[] => [spec.format(s.values[s.at[i]!]!)];
    return {
      length: s.at.length,
      head: [spec.label],
      label,
      values: (i) => [s.values[s.at[i]!]!],
      text,
      say: (i) => s.plot.point(spec.label, label(i), text(i)),
      box: (i) => {
        const [x, y] = at(s.at[i]!, share(s, s.at[i]!));
        return { x: x - MARK / 2, y: y - MARK / 2, width: MARK, height: MARK };
      },
      category: (i) => s.at[i]!,
      key: (i) => s.at[i]!,
      row: (i) => s.rows[s.at[i]!]!,
    };
  },
  legend: (s) => [{ text: s.spec.label, fill: s.spec.color }],
  describe(s) {
    if (s.at.length === 0) return s.messages.describe(s.spec.label, 0, '', '', '');
    const top = s.at.reduce((best, c) => (share(s, c) > share(s, best) ? c : best), s.at[0]!);
    return s.messages.describe(s.spec.label, s.at.length, s.rotation.text(s.rotation.categories[top]!), s.spec.format(s.values[top]!), s.spec.format(s.hi[top]!));
  },
};

/**
 * A closed polygon through each metric's value: the metrics are the categories of a band or point rotation axis, one
 * row each, and each value sits at its share of its metric's range. Radar series on one rotation axis share each
 * metric's range.
 */
export const radar = <R>(options: RadarOptions<R>): Series<R> => series(RADAR, options as unknown as RadarOptions<Row>);
