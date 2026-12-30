import type { Table, TableValue } from '../parts/tables.ts';
import type { AxisInfo, SeriesPoints } from './draw.ts';
import type { PlotMessages } from './messages.ts';

/** A shown series as the table and the keyboard read it: its points, label, id, and band or point axis. */
export interface ShownPoints {
  readonly id: string;
  readonly label: string;
  readonly points: SeriesPoints;
  /** The series' band or point axis, if it has one. */
  readonly axis: AxisInfo | undefined;
  /** The kind's own tables, which replace the one made from the points. */
  readonly tables?: (() => readonly Table[]) | undefined;
}

/** Point `i`'s row head as a value: its own `at`, else its category on the series' axis, else its label. */
const headOf = ({ points: p, axis }: ShownPoints, i: number): TableValue => p.at?.(i) ?? (axis && p.category ? axis.categories[p.category(i)]! : p.label(i));

/**
 * The tables of `shown`. One wide table when every series gives categories on the same axis: a row per category, a
 * column per value, headed by the series' `head`, or `messages.part` of each when it has several. Otherwise a table per
 * series, captioned with its label, or the kind's own `tables`. No table without points.
 */
export function tablesOf(shown: readonly ShownPoints[], name: string, msgs: PlotMessages): Table[] {
  if (shown.every((s) => s.points.length === 0)) return [];
  const axis = shown[0]?.axis;
  const first = (s: ShownPoints): string => s.axis?.label ?? msgs.category;
  if (!axis || !shown.every((s) => s.axis?.id === axis.id && s.points.category && !s.tables)) {
    return shown.flatMap((s) => s.tables?.() ?? [{ caption: s.label, rows: { head: [first(s), ...s.points.head], length: s.points.length, row: (i: number) => [s.points.label(i), ...s.points.text(i)] }, values: (i: number) => [headOf(s, i), ...s.points.values(i)] }]);
  }
  const at = shown.map(({ points }) => new Map(Array.from({ length: points.length }, (_, i) => [points.category!(i), i])));
  return [
    {
      caption: name,
      rows: {
        head: [first(shown[0]!), ...shown.flatMap(({ label, points: { head } }) => (head.length > 1 ? head.map((h) => msgs.part(label, h)) : head))],
        length: axis.categories.length,
        row: (c) => [axis.text(axis.categories[c]!), ...shown.flatMap((s, k) => {
          const i = at[k]!.get(c);
          return i === undefined ? s.points.head.map(() => msgs.noValue) : s.points.text(i);
        })],
      },
      values: (c) => [axis.categories[c]!, ...shown.flatMap((s, k) => {
        const i = at[k]!.get(c);
        return i === undefined ? s.points.head.map(() => null) : s.points.values(i);
      })],
    },
  ];
}

/** The keyboard cursor: a shown series by place and a point in it. */
export interface At {
  readonly series: number;
  readonly index: number;
}

/**
 * A point of a plot as the public API names it: its series' `id` and its place in the series' points, as the data
 * table lists them. In a kind colored by category (pie, funnel) the place counts the series' rows with a category,
 * hidden ones too, so an index names the same point before and after a point is hidden. Tooltip, highlight, and hidden
 * items use it.
 */
export interface PlotItem {
  readonly series: string;
  readonly index: number;
}

/** Point `i`'s box center in x, NaN for a point not drawn. */
const centerX = (p: SeriesPoints, i: number): number => {
  const b = p.box(i);
  return b.x + b.width / 2;
};

/**
 * The point of `to` that sits where point `i` of `from` does: the nearest category when both have them, else the
 * nearest box center in x, such as a scatter's. A series with no point drawn keeps the index, clamped to its end.
 */
function across(from: SeriesPoints, i: number, to: SeriesPoints): number {
  const [at, of] = from.category && to.category ? [from.category(i), to.category] : [centerX(from, i), (j: number) => centerX(to, j)];
  let [best, gap] = [-1, Infinity];
  for (let j = 0; j < to.length; j++) {
    const d = Math.abs(of(j) - at);
    if (d < gap) [best, gap] = [j, d];
  }
  return best < 0 ? Math.min(i, to.length - 1) : best;
}

/** The keys `moveAt` takes: visible-direction arrows (see `visibleKey`), and `Ctrl+Home` and `Ctrl+End` for Home and End with Control. */
const KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown', 'Ctrl+Home', 'Ctrl+End'];
const BACK = ['ArrowLeft', 'ArrowUp', 'PageUp'];

/**
 * Where `key` moves the cursor from `from` over the shown series' points, or undefined for a key that does not move
 * it. ArrowLeft and ArrowRight step in a series, PageUp and PageDown a tenth of its points (at least one), Home and End
 * go to its ends, Ctrl+Home to the first series' first point and Ctrl+End to the last one's last point. ArrowUp and
 * ArrowDown go to the previous and next series with points, at the same category or the nearest x. From no point a
 * forward key goes to the first point and a backward key to the last. At an edge the cursor stays.
 */
export function moveAt(key: string, from: At | null, lists: readonly SeriesPoints[]): At | undefined {
  const filled = lists.flatMap((p, s) => (p.length > 0 ? [s] : []));
  if (filled.length === 0 || !KEYS.includes(key)) return undefined;
  const end = (series: number): At => ({ series, index: lists[series]!.length - 1 });
  if (key === 'Ctrl+Home') return { series: filled[0]!, index: 0 };
  if (key === 'Ctrl+End') return end(filled.at(-1)!);
  if (!from) {
    const back = BACK.includes(key);
    const series = back ? filled.at(-1)! : filled[0]!;
    return back || key === 'End' ? end(series) : { series, index: 0 };
  }
  const points = lists[from.series]!;
  const last = points.length - 1;
  const step = { ArrowLeft: -1, ArrowRight: 1, PageUp: -Math.max(1, Math.floor(points.length / 10)), PageDown: Math.max(1, Math.floor(points.length / 10)) }[key];
  if (step !== undefined) return { series: from.series, index: Math.min(last, Math.max(0, from.index + step)) };
  if (key === 'Home' || key === 'End') return { series: from.series, index: key === 'Home' ? 0 : last };
  const to = key === 'ArrowDown' ? filled.find((s) => s > from.series) : filled.findLast((s) => s < from.series);
  return to === undefined ? from : { series: to, index: across(points, from.index, lists[to]!) };
}

/** The cursor `at` over `before`, on `now` after a redraw: the same series by id and the point with its key, else for a number key the first point past it. */
export function keepAt(at: At, before: readonly ShownPoints[], now: readonly ShownPoints[]): At | null {
  const was = before[at.series];
  const series = now.findIndex((s) => s.id === was?.id);
  const points = now[series]?.points;
  if (!was || !points || points.length === 0) return null;
  const key = was.points.key?.(at.index);
  const all = Array.from({ length: points.length }, (_, i) => i);
  const index = key === undefined || !points.key ? at.index : (all.find((i) => points.key!(i) === key) ?? (typeof key === 'number' ? all.find((i) => (points.key!(i) as number) >= key) : undefined) ?? points.length - 1);
  return { series, index: Math.min(index, points.length - 1) };
}

/** The `PlotItem` of shown point `at`. */
export function itemOf(shown: readonly ShownPoints[], at: At): PlotItem {
  const { id, points } = shown[at.series]!;
  return { series: id, index: points.item?.(at.index) ?? at.index };
}

/** The shown point `item` names, or null for one the plot does not show, such as a point of a hidden series. */
export function atOf(shown: readonly ShownPoints[], item: PlotItem | null | undefined): At | null {
  const series = item ? shown.findIndex((s) => s.id === item.series) : -1;
  const points = shown[series]?.points;
  if (!item || !points) return null;
  const index = points.item ? Array.from({ length: points.length }, (_, i) => i).find((i) => points.item!(i) === item.index) ?? -1 : item.index;
  return index >= 0 && index < points.length ? { series, index } : null;
}
