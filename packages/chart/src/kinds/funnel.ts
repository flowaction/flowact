import { ink, seriesColor } from '../parts/color.ts';
import { numberOf, read, series, type Box, type Category, type Field, type Frame, type Kind, type Mark, type PlotLegendEntry, type PathData, type PlotText, type Series, type SeriesOptions, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { DEFAULT_FUNNEL_MESSAGES, type FunnelMessages } from './funnel-messages.ts';

/**
 * How sections meet. `linear` narrows each section from its value to the next one's, `linear-sharp` as well but the
 * last section ends in a point, `step` keeps each section at its value's width. `pyramid` and `step-pyramid` ignore
 * values for the widths: the funnel is one triangle, or steps of equal width, from an apex that `direction` places.
 */
export type FunnelCurve = 'linear' | 'linear-sharp' | 'step' | 'pyramid' | 'step-pyramid';

/** What a `labels` function reads of a section. */
export interface FunnelSection {
  readonly category: Category;
  readonly value: number;
  /** The value's share of the first section's value, null when that is 0. */
  readonly share: number | null;
}

export interface FunnelOptions<R> extends SeriesOptions {
  /** Each row's section name, text or a finite number. A row without one has no section and no table row. */
  readonly category: Field<R, Category>;
  /** Each row's value, 0 or more. A row whose value is not a finite number keeps its place empty and reads "no value". */
  readonly value: Field<R, number>;
  /** Default `'linear'`. */
  readonly curve?: FunnelCurve;
  /** px between sections. Default 0. */
  readonly gap?: number;
  /** px. Rounds the corners a section does not share with a neighbour; every corner when `gap` is above 0. Default 0. */
  readonly cornerRadius?: number;
  /** `filled` paints each section; `outlined` draws its edge over a light fill. Default `'filled'`. */
  readonly variant?: 'filled' | 'outlined';
  /** `vertical` runs the sections from the top down, `horizontal` from the start side across. Default `'vertical'`. */
  readonly orientation?: 'vertical' | 'horizontal';
  /**
   * Where a pyramid's apex is. `increasing` at the first section, `decreasing` at the last, `auto` at the first when the
   * first value is at most the last one. Other curves follow the values. Default `'auto'`.
   */
  readonly direction?: 'auto' | 'increasing' | 'decreasing';
  /** Text per section: its value, its share of the first, its category, a function's text, or none. Default `'value'`. */
  readonly labels?: false | 'value' | 'percent' | 'category' | ((section: FunnelSection) => string);
  /** `center` inside the section, dropped where it does not fit; `outside` beside it, on the end side. Default `'center'`. */
  readonly labelPlacement?: 'center' | 'outside';
  readonly messages?: Partial<FunnelMessages>;
}

type Row = Record<string, unknown>;

interface FunnelSeries {
  readonly spec: Spec<FunnelOptions<Row>>;
  /** Per point, in row order, its place among the rows with a category, hidden ones included: its `hidden` index. */
  readonly rowAt: readonly number[];
  /** Per point, its row in the plot's `dataset`, which skips the rows without a category. */
  readonly rows: readonly number[];
  /** Per point, in row order. */
  readonly categories: readonly Category[];
  readonly names: readonly string[];
  readonly values: readonly (number | null)[];
  readonly shares: readonly (number | null)[];
  readonly colors: readonly string[];
  /** Each point's label text, empty for none. */
  readonly texts: readonly string[];
  /** The largest value, the width of the widest section on value curves. */
  readonly max: number;
  readonly apexAtStart: boolean;
  readonly percent: (share: number) => string;
  readonly messages: FunnelMessages;
  readonly plot: PlotMessages;
  readonly drawn: WeakMap<Frame, Geometry>;
  /** One entry per row with a category, hidden ones included. */
  readonly legend: readonly PlotLegendEntry[];
}

interface Section {
  /** Empty for a point without a section. */
  readonly path: PathData;
  readonly box: Box;
  readonly outline: PathData;
  readonly middle: readonly [number, number];
  /** px along the band and across the section at its middle. */
  readonly band: number;
  readonly across: number;
  /** Half the section's widest cross width. */
  readonly reach: number;
}

interface Geometry {
  readonly vertical: boolean;
  readonly gap: number;
  readonly sections: readonly Section[];
}

/** A section's cross widths at its start and end edges. */
type Edges = (at: { readonly width: number; readonly next: number | null; readonly last: boolean; readonly step: number; readonly steps: number; readonly from: number; readonly to: number }, widest: number) => readonly [number, number];

const CURVES: Readonly<Record<FunnelCurve, Edges>> = {
  linear: ({ width, next }) => [width, next ?? width],
  'linear-sharp': ({ width, next, last }) => [width, next ?? (last ? 0 : width)],
  step: ({ width }) => [width, width],
  pyramid: ({ from, to }, widest) => [widest * from, widest * to],
  'step-pyramid': ({ step, steps }, widest) => [(widest * step) / steps, (widest * step) / steps],
};

/** px kept free around the funnel, for the section outline and the keyboard cursor. */
const PAD = 4;
/** px between a section and its outside label. */
const BESIDE = 6;
const TEXT = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';

/**
 * The polygon through `points` with corner `i` rounded by a circle of radius `radii[i]` touching both its edges, shrunk
 * until it takes at most half of each edge. A repeated point, a zero-width edge, counts once. Each arc is one `C`.
 */
function roundedPolygon(points: readonly (readonly [number, number])[], radii: readonly number[]): PathData {
  const v: { p: readonly [number, number]; r: number }[] = [];
  const same = (a: readonly [number, number], b: readonly [number, number]): boolean => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
  points.forEach((p, i) => {
    const last = v.at(-1);
    if (last && same(last.p, p)) last.r = Math.max(last.r, radii[i]!);
    else v.push({ p, r: radii[i]! });
  });
  if (v.length > 1 && same(v[0]!.p, v.at(-1)!.p)) v[0]!.r = Math.max(v[0]!.r, v.pop()!.r);
  const out: (number | 'M' | 'L' | 'C' | 'Z')[] = [];
  v.forEach(({ p: [x, y], r }, i) => {
    const [px, py] = v[(i + v.length - 1) % v.length]!.p;
    const [nx, ny] = v[(i + 1) % v.length]!.p;
    const [l1, l2] = [Math.hypot(px - x, py - y), Math.hypot(nx - x, ny - y)];
    const [ax, ay, bx, by] = [(px - x) / l1, (py - y) / l1, (nx - x) / l2, (ny - y) / l2];
    const half = Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by))) / 2;
    // The circle touches each edge `t` px from the corner; a straight corner has nothing to round.
    const t = r > 0 && v.length > 2 && half < Math.PI / 2 - 1e-6 ? Math.min(r / Math.tan(half), l1 / 2, l2 / 2) : 0;
    out.push(i === 0 ? 'M' : 'L', x + ax * t, y + ay * t);
    if (t > 0) {
      // The arc's controls sit 4/3 tan(sweep / 4) radii from its ends, toward the corner.
      const k = (4 / 3) * Math.tan((Math.PI / 2 - half) / 2) * t * Math.tan(half);
      out.push('C', x + ax * (t - k), y + ay * (t - k), x + bx * (t - k), y + by * (t - k), x + bx * t, y + by * t);
    }
  });
  out.push('Z');
  return out;
}

const boxOf = (points: readonly (readonly [number, number])[]): Box => {
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};

const outside = (s: FunnelSeries): boolean => s.spec.options.labelPlacement === 'outside' && s.texts.some(Boolean);

function geometry(s: FunnelSeries, f: Frame): Geometry {
  const known = s.drawn.get(f);
  if (known) return known;
  const o = s.spec.options;
  const vertical = o.orientation !== 'horizontal';
  const { area } = f;
  // Outside labels take room on both sides, so the funnel stays centered.
  const room = !outside(s) ? 0 : vertical ? Math.max(...s.texts.map((t) => (t ? f.measure(t) : 0))) + BESIDE : BESIDE + 12;
  const length = Math.max(0, (vertical ? area.height : area.width) - 2 * PAD);
  const widest = Math.max(0, (vertical ? area.width : area.height) - 2 * PAD - 2 * room);
  const n = s.values.length;
  const gap = n > 1 ? Math.min(Math.max(0, o.gap ?? 0), length / (n - 1)) : 0;
  const band = n > 0 ? (length - gap * (n - 1)) / n : 0;
  const widths = s.values.map((v) => (v === null ? null : (v / s.max) * widest));
  const edges = CURVES[o.curve ?? 'linear'];
  const r = Math.max(0, o.cornerRadius ?? 0);
  const [cx, cy] = [area.x + area.width / 2, area.y + area.height / 2];
  const at = (m: number, c: number): [number, number] => (vertical ? [cx + c, area.y + PAD + m] : [area.x + PAD + m, cy + c]);
  const apex = (m: number): number => (length > 0 ? (s.apexAtStart ? m : length - m) / length : 0);
  const sections = s.values.map((v, i): Section => {
    const [m0, m1] = [i * (band + gap), i * (band + gap) + band];
    const [a, b] = edges({ width: widths[i] ?? 0, next: widths[i + 1] ?? null, last: i === n - 1, step: s.apexAtStart ? i + 1 : n - i, steps: n, from: apex(m0), to: apex(m1) }, widest);
    const corners = [at(m0, -a / 2), at(m0, a / 2), at(m1, b / 2), at(m1, -b / 2)];
    const [open0, open1] = [gap > 0 || i === 0, gap > 0 || i === n - 1];
    const path = v === null || a + b <= 0 ? [] : roundedPolygon(corners, [open0, open0, open1, open1].map((open) => (open ? r : 0)));
    const box = v === null ? boxOf([at(m0, -widest / 2), at(m1, widest / 2)]) : boxOf(corners);
    const rect: PathData = ['M', box.x, box.y, 'L', box.x + box.width, box.y, 'L', box.x + box.width, box.y + box.height, 'L', box.x, box.y + box.height, 'Z'];
    return { path, box, outline: path.length > 0 ? path : rect, middle: at((m0 + m1) / 2, 0), band, across: (a + b) / 2, reach: Math.max(a, b) / 2 };
  });
  const g = { vertical, gap, sections };
  s.drawn.set(f, g);
  return g;
}

const FUNNEL: Kind<FunnelOptions<Row>, FunnelSeries> = {
  name: 'funnel',
  coords: 'none',
  hit: 'shape',
  prepare(specs, rows, ctx) {
    if (specs.length > 1) throw new RangeError('a plot holds one funnel series');
    const number = new Intl.NumberFormat(ctx.locale);
    const percent = new Intl.NumberFormat(ctx.locale, { style: 'percent', maximumFractionDigits: 1 });
    return specs.map((spec) => {
      const o = spec.options;
      if (o.curve !== undefined && !Object.hasOwn(CURVES, o.curve)) throw new RangeError(`funnel ${spec.id} has an unknown curve ${String(o.curve)}`);
      const seen = new Set<Category>();
      const rowCategories: Category[] = [];
      const rowValues: (number | null)[] = [];
      const rowFrom: number[] = [];
      rows.forEach((row, i) => {
        const c = read(o.category, row as Row, i);
        if (typeof c !== 'string' && numberOf(c) === null) return;
        const category = c as Category;
        if (seen.has(category)) throw new RangeError(`funnel ${spec.id} has two rows for category ${category}`);
        seen.add(category);
        const v = numberOf(read(o.value, row as Row, i));
        if (v !== null && v < 0) throw new RangeError(`funnel ${spec.id} has a negative value for category ${category}`);
        rowCategories.push(category);
        rowValues.push(v);
        rowFrom.push(i);
      });
      const nameOf = (c: Category): string => (typeof c === 'number' ? number.format(c) : c);
      const legend = rowCategories.map((c, k): PlotLegendEntry => ({ text: nameOf(c), fill: o.color ?? seriesColor(k), point: k }));
      const rowAt = rowCategories.flatMap((_, k) => (spec.hidden?.has(k) ? [] : [k]));
      const categories = rowAt.map((k) => rowCategories[k]!);
      const values = rowAt.map((k) => rowValues[k]!);
      const valued = values.filter((v): v is number => v !== null);
      const first = valued[0] ?? 0;
      const shares = values.map((v) => (v === null || first === 0 ? null : v / first));
      const names = categories.map(nameOf);
      const how = o.labels ?? 'value';
      const texts = values.map((v, i) => {
        if (v === null || !how) return '';
        const share = shares[i]!;
        if (how === 'value') return spec.format(v);
        if (how === 'percent') return share === null ? '' : percent.format(share);
        if (how === 'category') return names[i]!;
        return how({ category: categories[i]!, value: v, share });
      });
      const direction = o.direction ?? 'auto';
      return {
        spec,
        rowAt,
        rows: rowAt.map((k) => rowFrom[k]!),
        categories,
        names,
        values,
        shares,
        colors: rowAt.map((k) => o.color ?? seriesColor(k)),
        texts,
        max: Math.max(0, ...valued),
        apexAtStart: direction === 'auto' ? first <= (valued.at(-1) ?? 0) : direction === 'increasing',
        percent: (share: number) => percent.format(share),
        messages: { ...DEFAULT_FUNNEL_MESSAGES, ...ctx.parts?.funnel, ...o.messages },
        plot: ctx.messages,
        drawn: new WeakMap(),
        legend,
      };
    });
  },
  extent: () => null,
  draw(s, f) {
    if (s.max <= 0) return [];
    const outlined = s.spec.options.variant === 'outlined';
    return geometry(s, f).sections.flatMap(({ path: d }, i): Mark[] => {
      if (d.length === 0) return [];
      const item = { series: s.spec.slot, index: i };
      const color = s.colors[i]!;
      return outlined ? [{ kind: 'path', d, fill: color, opacity: 0.2, item }, { kind: 'path', d, stroke: color, strokeWidth: 1.5 }] : [{ kind: 'path', d, fill: color, item }];
    });
  },
  labels(s, f) {
    if (s.max <= 0 || !s.texts.some(Boolean)) return [];
    const g = geometry(s, f);
    const beside = outside(s);
    const outlined = s.spec.options.variant === 'outlined';
    return s.texts.flatMap((text, i): PlotText[] => {
      const sec = g.sections[i]!;
      if (!text || sec.path.length === 0) return [];
      const width = f.measure(text) + 4;
      const [x, y] = sec.middle;
      if (beside) {
        if (g.vertical) return sec.band + g.gap < 13 ? [] : [{ kind: 'text', x: x + sec.reach + BESIDE, y, text, anchor: 'start', baseline: 'central' }];
        return width > sec.band + g.gap ? [] : [{ kind: 'text', x, y: y + sec.reach + BESIDE + 6, text, anchor: 'middle', baseline: 'central' }];
      }
      const [wx, wy] = g.vertical ? [sec.across, sec.band] : [sec.band, sec.across];
      if (width > wx || wy < 13) return [];
      return [{ kind: 'text', x, y, text, anchor: 'middle', baseline: 'central', fill: outlined ? TEXT : ink(f.color(s.colors[i]!)) }];
    });
  },
  points(s, f): SeriesPoints {
    const g = geometry(s, f);
    const { spec, plot } = s;
    const text = (i: number): string[] => {
      const [v, share] = [s.values[i]!, s.shares[i]!];
      return v === null ? [plot.noValue, plot.noValue] : [spec.format(v), share === null ? plot.noValue : s.percent(share)];
    };
    return {
      length: s.max > 0 ? s.values.length : 0,
      head: [spec.label, s.messages.share],
      label: (i) => s.names[i]!,
      values: (i) => [s.values[i]!, s.shares[i]!],
      text,
      say: (i) => plot.point(spec.label, s.names[i]!, text(i)),
      box: (i) => g.sections[i]!.box,
      shape: (i) => g.sections[i]!.outline,
      category: (i) => s.rowAt[i]!,
      key: (i) => s.rowAt[i]!,
      item: (i) => s.rowAt[i]!,
      row: (i) => s.rows[i]!,
    };
  },
  legend: (s) => s.legend,
  describe(s) {
    const valued = s.values.filter((v): v is number => v !== null);
    if (s.max <= 0) return s.messages.describe(s.spec.label, 0, '', '');
    return s.messages.describe(s.spec.label, valued.length, s.spec.format(valued[0]!), s.spec.format(valued.at(-1)!));
  },
};

/**
 * Funnel and pyramid sections: one per row in row order, colored by category. Value curves make each section's width
 * its value's share of the largest; pyramid curves cut one triangle into sections of equal length.
 */
export const funnel = <R>(options: FunnelOptions<R>): Series<R> => series(FUNNEL, options as unknown as FunnelOptions<Row>);
