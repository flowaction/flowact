import { ink } from '../parts/color.ts';
import { cut } from '../plot/axes.ts';
import type { ContinuousColorMap, PiecewiseColorMap } from '../plot/color.ts';
import { series, type Box, type Category, type Field, type Frame, type Kind, type Mark, type PlotText, type Series, type SeriesOptions } from '../plot/draw.ts';
import { labelOf, leaf, readTrees, TREE, treePoints, type Row, type TreeSeries } from './tree.ts';
import { inset, layoutForest } from './treemap-layout.ts';
import type { TreemapMessages } from './treemap-messages.ts';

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

type TreemapSeries = TreeSeries<TreemapOptions<Row>, Geometry>;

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

function geometry(s: TreemapSeries, f: Frame): Geometry {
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

const TREEMAP: Kind<TreemapOptions<Row>, TreemapSeries> = {
  name: 'treemap',
  coords: 'none',
  hit: 'shape',
  prepare: (specs, rows, ctx) => readTrees('treemap', specs, rows, ctx),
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
    return treePoints(s, (i) => boxes[i]!);
  },
  ...TREE,
};

/**
 * A treemap: nodes of a hierarchy, read from one row each through `node` and `parent`, as nested boxes with areas
 * proportional to their values (squarified). Leaves take their top-level node's color, or `colorMap`'s.
 */
export const treemap = <R>(options: TreemapOptions<R>): Series<R> => series(TREEMAP, options as unknown as TreemapOptions<Row>);
