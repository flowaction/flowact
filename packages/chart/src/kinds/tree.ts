// What the kinds that draw a hierarchy share: a tree read from one row per node, its points, its table and its arrow keys.
import { seriesColor } from '../parts/color.ts';
import { colorLegend } from '../parts/legend.ts';
import { colorScale } from '../plot/color.ts';
import { numberOf, read, type Box, type Category, type Frame, type Kind, type PlotLegendEntry, type PrepareContext, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { childrenOf, type Forest } from './treemap-layout.ts';
import { DEFAULT_TREEMAP_MESSAGES, type TreemapMessages } from './treemap-messages.ts';
import type { TreemapOptions } from './treemap.ts';

export type Row = Record<string, unknown>;
export type TreeOptions = Omit<TreemapOptions<Row>, 'padding'>;

export interface TreeSeries<O, G> {
  readonly spec: Spec<O>;
  /** Nodes in depth-first preorder, each node's children largest first. */
  readonly forest: Forest;
  readonly parent: Int32Array;
  readonly ids: readonly Category[];
  readonly names: readonly string[];
  /** Each node's row in the plot's `dataset`, in the same preorder as `ids`. */
  readonly rows: readonly number[];
  /** 1 for a leaf without a value, and for a parent whose leaves have none. */
  readonly missing: Uint8Array;
  /** A leaf's fill; unused for a parent. */
  readonly fills: readonly string[];
  readonly leaves: number;
  readonly total: number;
  readonly legend: readonly PlotLegendEntry[];
  readonly messages: TreemapMessages;
  readonly plot: PlotMessages;
  readonly drawn: WeakMap<Frame, G>;
}

type AnyTree = TreeSeries<TreeOptions, unknown>;

const categoryOf = (v: unknown): Category | null => (typeof v === 'string' ? (v === '' ? null : v) : numberOf(v));

export const leaf = (s: AnyTree, i: number): boolean => s.forest.end[i] === i + 1;
const valueOf = (s: AnyTree, i: number): number | null => (s.missing[i] ? null : s.forest.value[i]!);
const textOf = (s: AnyTree, i: number): string => {
  const v = valueOf(s, i);
  return v === null ? s.plot.noValue : s.spec.format(v);
};
export function trail(s: AnyTree, i: number): string {
  const names: string[] = [];
  for (let k = i; k >= 0; k = s.parent[k]!) names.push(s.names[k]!);
  return s.messages.trail(names.reverse());
}
export function labelOf(s: AnyTree, i: number): string {
  const how = s.spec.options.labels ?? true;
  if (how === false) return '';
  if (how === true) return s.names[i]!;
  return how({ id: s.ids[i]!, name: s.names[i]!, value: valueOf(s, i), depth: s.forest.depth[i]!, leaf: leaf(s, i) });
}

/** Reads the hierarchy of the one series a plot of `kind` holds. */
export function readTrees<O extends TreeOptions, G>(kind: string, specs: readonly Spec<O>[], rows: readonly unknown[], ctx: PrepareContext): TreeSeries<O, G>[] {
  if (specs.length > 1) throw new RangeError(`a plot draws one ${kind}, not ${specs.length}`);
  const number = new Intl.NumberFormat(ctx.locale);
  return specs.map((spec) => {
    const o = spec.options;
    // Keyed by text, so a parent `'1'` read from text finds node `1`.
    const at = new Map<string, number>();
    const ids: Category[] = [];
    const ups: (Category | null)[] = [];
    const own: (number | null)[] = [];
    const names: string[] = [];
    const from: number[] = [];
    rows.forEach((row, r) => {
      const id = categoryOf(read(o.node, row as Row, r));
      if (id === null) return;
      if (at.has(String(id))) throw new RangeError(`${kind} ${spec.id} has two rows for node ${id}`);
      at.set(String(id), ids.length);
      ids.push(id);
      from.push(r);
      ups.push(categoryOf(read(o.parent, row as Row, r)));
      own.push(numberOf(read(o.value, row as Row, r)));
      const name = (o.category && categoryOf(read(o.category, row as Row, r))) ?? id;
      names.push(typeof name === 'number' ? number.format(name) : name);
    });
    const n = ids.length;
    const kids: number[][] = ids.map(() => []);
    const roots: number[] = [];
    ups.forEach((up, k) => {
      if (up === null) return roots.push(k);
      const p = at.get(String(up));
      if (p === undefined) throw new RangeError(`${kind} ${spec.id} node ${ids[k]} has no parent ${up}`);
      kids[p]!.push(k);
    });
    // Parents before children; a node no root reaches is in, or under, a cycle of parents.
    const order: number[] = [];
    for (const stack = [...roots]; stack.length > 0; ) {
      const k = stack.pop()!;
      order.push(k);
      for (const c of kids[k]!) stack.push(c);
    }
    if (order.length < n) {
      const seen = new Set(order);
      throw new RangeError(`${kind} ${spec.id} node ${ids[ids.findIndex((_, k) => !seen.has(k))]} has no top-level ancestor: its parents form a cycle`);
    }
    const sum = new Float64Array(n);
    /** 1 for a leaf without a value, and for a parent whose leaves have none. */
    const blank = new Uint8Array(n);
    const size = new Int32Array(n);
    for (let q = n - 1; q >= 0; q--) {
      const k = order[q]!;
      size[k] = 1;
      if (kids[k]!.length === 0) {
        const v = own[k]!;
        if (v !== null && v < 0) throw new RangeError(`${kind} ${spec.id} has a negative value for node ${ids[k]}`);
        [sum[k], blank[k]] = [v ?? 0, v === null ? 1 : 0];
      } else {
        blank[k] = 1;
        for (const c of kids[k]!) [sum[k], size[k], blank[k]] = [sum[k]! + sum[c]!, size[k]! + size[c]!, blank[k]! & blank[c]!];
      }
    }
    // Largest first, as the squarified layout wants; the sort is stable, so equal values keep row order.
    // A top-level node's color slot is its place in row order, so a change of values does not recolor it.
    const slot = new Map(roots.map((k, r) => [k, r]));
    for (const list of [roots, ...kids]) list.sort((a, b) => sum[b]! - sum[a]!);
    const value = new Float64Array(n);
    const end = new Int32Array(n);
    const depth = new Uint16Array(n);
    const parent = new Int32Array(n);
    const missing = new Uint8Array(n);
    const fills: string[] = new Array(n);
    const pre: number[] = [];
    const color = o.colorMap && colorScale(o.colorMap);
    /** A node, its depth, its parent's place in preorder, and its top-level ancestor's place among the roots. */
    const stack: [node: number, depth: number, parent: number, top: number][] = roots.map((k): [number, number, number, number] => [k, 0, -1, slot.get(k)!]).reverse();
    while (stack.length > 0) {
      const [k, d, up, top] = stack.pop()!;
      const i = pre.length;
      pre.push(k);
      [value[i], end[i], depth[i], parent[i]] = [sum[k]!, i + size[k]!, d, up];
      missing[i] = blank[k]!;
      fills[i] = (color && color(sum[k]!)) ?? o.color ?? seriesColor(top);
      for (let c = kids[k]!.length - 1; c >= 0; c--) stack.push([kids[k]![c]!, d + 1, i, top]);
    }
    const messages = { ...DEFAULT_TREEMAP_MESSAGES, ...ctx.parts?.treemap, ...o.messages };
    const legend = o.colorMap ? colorLegend(o.colorMap, color!, spec.format, messages) : [...slot].map(([k, r]): PlotLegendEntry => ({ text: names[k]!, fill: o.color ?? seriesColor(r), fixed: true }));
    return {
      spec,
      forest: { value, end, depth },
      parent,
      ids: pre.map((k) => ids[k]!),
      names: pre.map((k) => names[k]!),
      rows: pre.map((k) => from[k]!),
      missing,
      fills,
      leaves: kids.filter((c) => c.length === 0).length,
      total: roots.reduce((t, k) => t + sum[k]!, 0),
      legend,
      messages,
      plot: ctx.messages,
      drawn: new WeakMap(),
    };
  });
}

/** `box` is where a node is drawn. */
export function treePoints(s: AnyTree, box: (i: number) => Box): SeriesPoints {
  const { spec, plot } = s;
  return {
    // A series without a total draws nothing, so it reads as empty.
    length: s.total > 0 ? s.names.length : 0,
    head: [spec.label],
    label: (i) => trail(s, i),
    values: (i) => [valueOf(s, i)],
    text: (i) => [textOf(s, i)],
    say: (i) => plot.point(spec.label, trail(s, i), [textOf(s, i)]),
    box,
    // The node's id: a change of values reorders the preorder, and the cursor stays on its node.
    key: (i) => String(s.ids[i]),
    row: (i) => s.rows[i]!,
  };
}

/** The members of a tree kind that do not depend on how it is drawn. */
export const TREE = {
  extent: () => null,
  tables: (s) => [{ caption: s.spec.label, rows: { head: [s.messages.path, s.spec.label], length: s.total > 0 ? s.names.length : 0, row: (i) => [trail(s, i), textOf(s, i)] }, values: (i) => [trail(s, i), valueOf(s, i)] }],
  move(s, from, key) {
    const { end } = s.forest;
    const up = s.parent[from]!;
    if (key === 'ArrowUp') return up < 0 ? from : up;
    if (key === 'ArrowDown') return end[from]! > from + 1 ? from + 1 : from;
    if (key === 'ArrowRight') return end[from]! < (up < 0 ? end.length : end[up]!) ? end[from]! : from;
    if (key !== 'ArrowLeft') return undefined;
    const siblings = childrenOf(s.forest, up);
    return siblings[siblings.indexOf(from) - 1] ?? from;
  },
  legend: (s) => s.legend,
  describe: (s) => s.messages.describe(s.spec.label, s.leaves, s.spec.format(s.total), s.names[0] ?? ''),
} satisfies Partial<Kind<TreeOptions, AnyTree>>;
