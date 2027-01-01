/**
 * Error bars: a whisker at each point of a bar, line, or scatter series, from the low end of what the value may be to
 * the high end. They come in as the series' `error` option and wrap its kind, so a plot without them carries none of this.
 */
import { numberOf, numericScale, read, type AxisIds, type AxisInfo, type Dir, type Field, type Frame, type Kind, type Mark, type PathData, type PrepareContext, type SeriesPoints, type Spec, type Table } from '../plot/draw.ts';
import { bandColumns } from '../sample.ts';
import { DEFAULT_ERROR_BAR_MESSAGES, type ErrorBarMessages } from './error-bars-messages.ts';

interface ErrorBarBase {
  /** CSS color or `var(--name, fallback)`. Default the text color on bars, and the point's color on a line and a scatter. */
  readonly color?: string;
  readonly messages?: Partial<ErrorBarMessages>;
}

/** `margin` for the same distance both ways, or `low` and `high` for the ends themselves. */
export type ErrorBarOptions<R> = ErrorBarBase &
  (
    | {
        /** How far the value may be off either way, such as a standard deviation. Its sign is not read. */
        readonly margin: Field<R, number>;
        readonly low?: undefined;
        readonly high?: undefined;
      }
    | {
        readonly margin?: undefined;
        /** The ends, as values of the axis. A row with one of them has a whisker to that side only. */
        readonly low?: Field<R, number>;
        readonly high?: Field<R, number>;
      }
  );

declare const ERRORS: unique symbol;
/** Error bars `errorBars` makes. Pass them in a series' `error`; they have no members to read. */
export interface ErrorBars<R> {
  readonly [ERRORS]: (row: R) => void;
}

type AnyKind = Kind<AxisIds, unknown>;
type Row = Record<string, unknown>;

/** What `prepare` of the plot holds of a series' `error`. Its options are its own members, so equal ones compare shallowly equal. */
export type ErrorPlug = ErrorBarOptions<Row> & {
  /** `kind` for the one series `spec`, with the whiskers in its axis, marks, points, and tables. */
  on(kind: AnyKind, spec: Spec<AxisIds>, rows: readonly unknown[], ctx: PrepareContext): AnyKind;
};

const TEXT = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';
/** px from a whisker to each end of its caps, at most. */
const CAP = 4;
const WIDTH = 1.5;
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#ffffff))';

/** The ends of row `i`, the low one first: NaN for one it does not have. */
function ends(o: ErrorBarOptions<Row>, value: number, row: Row, i: number): readonly [low: number, high: number] {
  if (o.margin !== undefined) {
    const m = Math.abs(numberOf(read(o.margin, row, i)) ?? Number.NaN);
    return [value - m, value + m];
  }
  const [a, b] = [o.low, o.high].map((f) => (f === undefined ? null : numberOf(read(f, row, i))) ?? Number.NaN) as [number, number];
  return a > b ? [b, a] : [a, b];
}

function on(this: ErrorPlug, kind: AnyKind, spec: Spec<AxisIds>, rows: readonly unknown[], ctx: PrepareContext): AnyKind {
  const o = spec.options as AxisIds & { value?: Field<Row, number>; xValue?: Field<Row, number>; yValue?: Field<Row, number>; stack?: string; colorMap?: unknown };
  if (o.stack !== undefined) throw new RangeError(`${kind.name} ${spec.id} is stacked, and error bars need a value that starts at 0`);
  const messages = { ...DEFAULT_ERROR_BAR_MESSAGES, ...ctx.parts?.errorBars, ...this.messages };
  const [x, y] = [ctx.axis('x', o.x), ctx.axis('y', o.y)];
  const across = y.scale === 'band';
  const [dir, axis, by]: [Dir, AxisInfo, AxisInfo] = across ? ['x', x, y] : ['y', y, x];
  const isBar = kind.name === 'bar';
  /** Whether row `i` has a place on the other axis, and so a point. */
  const placed = (i: number): boolean => (o.xValue !== undefined ? numberOf(read(o.xValue, rows[i] as Row, i)) !== null : by.categories.length > 0 ? by.category(i) >= 0 : (by.time(i) ?? by.value(i)) !== null);
  let [min, max] = [Infinity, -Infinity];
  const found = rows.map((row, i) => {
    const value = numberOf(read((o.value ?? o.yValue)!, row as Row, i));
    if (value === null || !placed(i)) return null;
    const [low, high] = ends(this, value, row as Row, i);
    // A log axis has no place for 0 and below.
    for (const v of [low, high]) if (!Number.isNaN(v) && (axis.scale !== 'log' || v > 0)) [min, max] = [Math.min(min, v), Math.max(max, v)];
    return { value, low, high };
  });
  const text = (v: number): string => (o.xValue === undefined ? spec.format(v) : axis.text(v));
  const cells = (row: number): number[] => [found[row]!.low, found[row]!.high];
  const values = (row: number): (number | null)[] => cells(row).map((v) => (Number.isNaN(v) ? null : v));
  const texts = (row: number): string[] => cells(row).map((v) => (Number.isNaN(v) ? ctx.messages.noValue : text(v)));
  const heads = [messages.low, messages.high];

  const marks = (f: Frame, points: SeriesPoints, colors: ReadonlyMap<number, string>): Mark[] => {
    const scale = f[dir as 'x' | 'y'](axis.id);
    if (!numericScale(scale)) throw new TypeError('error bar axes changed after prepare');
    const [d0, d1] = scale.domain;
    const inside = (v: number): boolean => v >= Math.min(d0, d1) && v <= Math.max(d0, d1);
    const px = (v: number): number => scale.map(Math.min(Math.max(v, Math.min(d0, d1)), Math.max(d0, d1)));
    const stroke = this.color ?? (isBar ? TEXT : spec.color);
    const at = Array.from({ length: points.length }, (_, i) => {
      const { value, low, high } = found[points.row!(i)!]!;
      const b = points.box(i);
      return { i, value, low, high, mid: across ? b.y + b.height / 2 : b.x + b.width / 2, cap: isBar ? Math.min(CAP, (across ? b.height : b.width) / 2) : CAP };
    }).filter((p) => !Number.isNaN(p.low) || !Number.isNaN(p.high));
    const [start, length] = across ? [f.area.y, f.area.height] : [f.area.x, f.area.width];
    const columns = Math.max(1, Math.floor(length));
    if (at.length > 2 * columns) {
      const spans = at.map((p) => [px(Number.isNaN(p.low) ? p.value : p.low), px(Number.isNaN(p.high) ? p.value : p.high)].sort((a, b) => a - b));
      return bandColumns(at.map((p) => p.mid - start), spans.map((s) => s[0]!), spans.map((s) => s[1]!), columns).map(({ x: c, lo, hi }): Mark => ({ kind: 'rect', ...(across ? { x: lo, y: start + c, width: hi - lo, height: 1 } : { x: start + c, y: lo, width: 1, height: hi - lo }), fill: stroke, opacity: 0.5 }));
    }
    return at.flatMap(({ i, value, low, high, mid, cap }): Mark[] => {
      const point = (along: number, off: number): [number, number] => (across ? [along, mid + off] : [mid + off, along]);
      const d = [low, high].flatMap((v, k) => {
        if (Number.isNaN(v)) return [];
        const end = px(v);
        const from = px([low, high][1 - k]!);
        // Both ends share one line; an end past the axis has no cap, as the whisker goes on.
        return [...(k === 1 && !Number.isNaN(low) ? [] : ['M', ...point(Number.isNaN(from) ? px(value) : from, 0), 'L', ...point(end, 0)]), ...(inside(v) ? ['M', ...point(end, -cap), 'L', ...point(end, cap)] : [])];
      }) as PathData;
      const item = { series: spec.slot, index: i };
      return [
        // An edge of the surface's color, so the half inside a bar stands out from any fill.
        ...(isBar ? [{ kind: 'path', d, stroke: SURFACE, strokeWidth: WIDTH + 2, item } as const] : []),
        { kind: 'path', d, stroke: this.color ?? colors.get(i) ?? stroke, strokeWidth: WIDTH, item },
      ];
    });
  };

  return {
    ...kind,
    extent(s, to) {
      const own = kind.extent(s, to);
      return to !== dir || min > max ? own : own ? { min: Math.min(own.min, min), max: Math.max(own.max, max) } : { min, max };
    },
    draw(s, f) {
      const base = kind.draw(s, f);
      // A color map colors each point of a scatter; its whisker follows.
      const colors = new Map<number, string>();
      if (!isBar && o.colorMap) for (const m of base) if (m.item && 'fill' in m && m.fill) colors.set(m.item.index, m.fill);
      const own = marks(f, kind.points(s, f), colors);
      // Over bars, whose fill would hide the half inside them; under the marks of a line and a scatter.
      return isBar ? [...base, ...own] : [...own, ...base];
    },
    points(s, f) {
      const p = kind.points(s, f);
      const row = (i: number): number => p.row!(i)!;
      return {
        ...p,
        head: [...(p.head.length === 1 && o.xValue === undefined ? [messages.value] : p.head), ...heads],
        values: (i) => [...p.values(i), ...values(row(i))],
        text: (i) => [...p.text(i), ...texts(row(i))],
        say: (i) => messages.say(p.say(i), ...(cells(row(i)).map((v) => (Number.isNaN(v) ? null : text(v))) as [string | null, string | null])),
      };
    },
    ...(kind.tables && {
      tables(s: unknown): Table[] {
        const from = (s as { readonly rows: ArrayLike<number> }).rows;
        return kind.tables!(s).map((t) => ({ ...t, rows: { ...t.rows, head: [...t.rows.head, ...heads], row: (i) => [...t.rows.row(i), ...texts(from[i]!)] }, ...(t.values && { values: (i: number) => [...t.values!(i), ...values(from[i]!)] }) }));
      },
    }),
  };
}

/** Whiskers that show how sure each value of a `bar`, `line`, or `scatter` is. Pass them in the series' `error`. */
export const errorBars = <R>(options: ErrorBarOptions<R>): ErrorBars<R> => ({ ...options, on }) as unknown as ErrorBars<R>;
