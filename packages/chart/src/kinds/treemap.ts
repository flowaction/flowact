import { ink, seriesColor } from '../parts/color.ts';
import { colorLegend } from '../parts/legend.ts';
import { cut } from '../plot/axes.ts';
import { colorScale, type ContinuousColorMap, type PiecewiseColorMap } from '../plot/color.ts';
import { numberOf, read, series, type Box, type Category, type Field, type Frame, type Kind, type Mark, type PlotLegendEntry, type PlotText, type Series, type SeriesOptions, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { childrenOf, inset, layoutForest, type Forest } from './treemap-layout.ts';
import { DEFAULT_TREEMAP_MESSAGES, type TreemapMessages } from './treemap-messages.ts';

/** What a `labels` function reads of a node. */
export interface TreemapNode {
  readonly id: Category;
  /** Its `category` as text, else its id. */
  readonly name: string;
  /** A leaf's value, or a parent's total; null for a leaf without a value. */
  readonly value: number | null;
  /** 0 for a top-level node. */
  readonly depth: number;
  readonly leaf: boolean;
}

export interface TreemapOptions<R> extends SeriesOptions {
  /** Each row's node id, text or a finite number, unique in the series. A row without one draws nothing. */
  readonly node: Field<R, Category>;
  /** Each row's parent node id. A row without one is a top-level node. */
  readonly parent: Field<R, Category>;
  /** A leaf row's value, 0 or more; a row without a finite number is a leaf without a value. A parent's value is the total of its leaves, and its row's own value is not read. */
  readonly value: Field<R, number>;
  /** Each row's name, text or a finite number. Default its node id. */
  readonly category?: Field<R, Category>;
  /** px between neighbouring nodes and from their parent's inner edge: one for every depth, or one per depth from the top level, the last one for deeper levels. Default 1. */
  readonly padding?: number | readonly number[];
  /** Text on each node: its name, or a function's text, empty for none. A parent's text heads its box, a leaf's sits at its top; text too wide for its box keeps its first letters and an ellipsis, and is left out when not one letter fits. Default true. */
  readonly labels?: boolean | ((node: TreemapNode) => string);
  /** Leaf colors by value. Default each top-level node's slot color for its leaves. */
  readonly colorMap?: ContinuousColorMap | PiecewiseColorMap;
  readonly messages?: Partial<TreemapMessages>;
}

type Row = Record<string, unknown>;

interface TreeSeries {
  readonly spec: Spec<TreemapOptions<Row>>;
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
  readonly drawn: WeakMap<Frame, Geometry>;
}

interface Geometry {
  readonly boxes: readonly Box[];
  /** A parent's head text where it got a head. */
  readonly heads: readonly (string | undefined)[];
}

/** px kept free around the plot area, for the outer outline and the keyboard cursor. */
const PAD = 2;
/** px of a parent's head line. A parent shorter than two of them gets none. */
const HEAD = 16;
/** px from a box's start edge to its text, and the least room a text keeps on its end side. */
const GAP = 4;
const BASE = 12;
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#fff))';
const PARENT = { fill: SURFACE, stroke: 'var(--fs-chart-axis,var(--fs-border-strong,#94a3b8))', strokeWidth: 1 };

const categoryOf = (v: unknown): Category | null => (typeof v === 'string' ? (v === '' ? null : v) : numberOf(v));


const leaf = (s: TreeSeries, i: number): boolean => s.forest.end[i] === i + 1;
const valueOf = (s: TreeSeries, i: number): number | null => (s.missing[i] ? null : s.forest.value[i]!);
const textOf = (s: TreeSeries, i: number): string => {
  const v = valueOf(s, i);
  return v === null ? s.plot.noValue : s.spec.format(v);
};
function trail(s: TreeSeries, i: number): string {
  const names: string[] = [];
  for (let k = i; k >= 0; k = s.parent[k]!) names.push(s.names[k]!);
  return s.messages.trail(names.reverse());
}
function labelOf(s: TreeSeries, i: number): string {
  const how = s.spec.options.labels ?? true;
  if (how === false) return '';
  if (how === true) return s.names[i]!;
  return how({ id: s.ids[i]!, name: s.names[i]!, value: valueOf(s, i), depth: s.forest.depth[i]!, leaf: leaf(s, i) });
}

function geometry(s: TreeSeries, f: Frame): Geometry {
  const known = s.drawn.get(f);
  if (known) return known;
  const p = s.spec.options.padding ?? 1;
  const padding = (d: number): number => {
    const v = typeof p === 'number' ? p : p[Math.min(d, p.length - 1)];
    return v !== undefined && Number.isFinite(v) ? Math.max(0, v) : 0;
  };
  const heads: (string | undefined)[] = [];
  const boxes = layoutForest(s.forest, inset(f.area, PAD), padding, (i, b) => {
    if (b.height < 2 * HEAD) return 0;
    const text = cut(labelOf(s, i), b.width - 2 * GAP, f.measure);
    if (!text) return 0;
    heads[i] = text;
    return HEAD;
  });
  const g = { boxes, heads };
  s.drawn.set(f, g);
  return g;
}

const TREEMAP: Kind<TreemapOptions<Row>, TreeSeries> = {
  name: 'treemap',
  coords: 'none',
  hit: 'shape',
  prepare(specs, rows, ctx) {
    if (specs.length > 1) throw new RangeError(`a plot draws one treemap, not ${specs.length}`);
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
        if (at.has(String(id))) throw new RangeError(`treemap ${spec.id} has two rows for node ${id}`);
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
        if (p === undefined) throw new RangeError(`treemap ${spec.id} node ${ids[k]} has no parent ${up}`);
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
        throw new RangeError(`treemap ${spec.id} node ${ids[ids.findIndex((_, k) => !seen.has(k))]} has no top-level ancestor: its parents form a cycle`);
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
          if (v !== null && v < 0) throw new RangeError(`treemap ${spec.id} has a negative value for node ${ids[k]}`);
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
      const messages = { ...DEFAULT_TREEMAP_MESSAGES, ...o.messages };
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
  },
  extent: () => null,
  draw(s, f) {
    const { boxes } = geometry(s, f);
    const marks: Mark[] = [];
    boxes.forEach((b, i) => {
      if (b.width > 0 && b.height > 0) marks.push({ kind: 'rect', ...b, ...(leaf(s, i) ? { fill: s.fills[i]!, stroke: SURFACE, strokeWidth: 1 } : PARENT), item: { series: s.spec.slot, index: i } });
    });
    return marks;
  },
  labels(s, f) {
    if (s.spec.options.labels === false) return [];
    const { boxes, heads } = geometry(s, f);
    const out: PlotText[] = [];
    boxes.forEach((b, i) => {
      // A leaf's text too wide for its box keeps its first letters and an ellipsis, so a narrow box still says what it is.
      const text = leaf(s, i) ? b.height >= HEAD && cut(labelOf(s, i), b.width - 2 * GAP, f.measure) : heads[i];
      if (!text) return;
      out.push({ kind: 'text', x: b.x + GAP, y: b.y + BASE, text, anchor: 'start', ...(leaf(s, i) && { fill: ink(f.color(s.fills[i]!)) }) });
    });
    return out;
  },
  points(s, f) {
    const { boxes } = geometry(s, f);
    const { spec, plot } = s;
    return {
      // A series without a total draws nothing, so it reads as empty.
      length: s.total > 0 ? boxes.length : 0,
      head: [spec.label],
      label: (i) => trail(s, i),
      values: (i) => [valueOf(s, i)],
      text: (i) => [textOf(s, i)],
      say: (i) => plot.point(spec.label, trail(s, i), [textOf(s, i)]),
      box: (i) => boxes[i]!,
      // The node's id: a change of values reorders the preorder, and the cursor stays on its node.
      key: (i) => String(s.ids[i]),
      row: (i) => s.rows[i]!,
    };
  },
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
};

/**
 * A treemap: nodes of a hierarchy, read from one row each through `node` and `parent`, as nested boxes with areas
 * proportional to their values (squarified). Leaves take their top-level node's color, or `colorMap`'s.
 */
export const treemap = <R>(options: TreemapOptions<R>): Series<R> => series(TREEMAP, options as unknown as TreemapOptions<Row>);
