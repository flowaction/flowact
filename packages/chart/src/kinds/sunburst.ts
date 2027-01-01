import { ink } from '../parts/color.ts';
import { cut } from '../plot/axes.ts';
import { series, type Frame, type Kind, type PathData, type PlotText, type Series } from '../plot/draw.ts';
import { polar, roundedSector, sectorBox } from '../plot/shape.ts';
import { px, type PieRadius } from './pie.ts';
import { labelOf, leaf, readTrees, TREE, treePoints, type Row, type TreeSeries } from './tree.ts';
import type { TreemapOptions } from './treemap.ts';

/** The hierarchy, labels, and colors of a treemap, drawn as rings. */
export interface SunburstOptions<R> extends Omit<TreemapOptions<R>, 'padding'> {
  /** The hole in the middle. Default 0. */
  readonly innerRadius?: PieRadius;
}

interface Geometry {
  readonly cx: number;
  readonly cy: number;
  /** The radius ring `depth` starts at. */
  ring(depth: number): number;
  /** Per node, the angles it takes; equal for a node without a value. */
  readonly angles: readonly (readonly [number, number])[];
  readonly paths: readonly PathData[];
}
type SunburstSeries = TreeSeries<SunburstOptions<Row>, Geometry>;

/** px kept free around the outer ring, for its outline and the keyboard cursor. */
const PAD = 4;
/** px of a line of text, and the least room it keeps to the edges of its place. */
const LINE = 13;
const GAP = 3;
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#fff))';
const PARENT = { fill: SURFACE, stroke: 'var(--fs-chart-axis,var(--fs-border-strong,#94a3b8))', strokeWidth: 1 };

function geometry(s: SunburstSeries, f: Frame): Geometry {
  const known = s.drawn.get(f);
  if (known) return known;
  const { value, end, depth } = s.forest;
  const { area } = f;
  const outer = Math.max(0, Math.min(area.width, area.height) / 2 - PAD);
  const inner = Math.min(outer, Math.max(0, px(s.spec.options.innerRadius, outer) ?? 0));
  const levels = depth.reduce((most, d) => Math.max(most, d + 1), 1);
  const ring = (d: number): number => inner + ((outer - inner) * d) / levels;
  const [cx, cy] = [area.x + area.width / 2, area.y + area.height / 2];
  const angles: [number, number][] = new Array(end.length);
  // Preorder: a node's children start where it does, and each next one where the last one ends.
  const place = (from: number, to: number, start: number): void => {
    let a = start;
    for (let i = from; i < to; i = end[i]!) {
      const next = a + (s.total > 0 ? (value[i]! / s.total) * 360 : 0);
      angles[i] = [a, next];
      a = next;
    }
  };
  place(0, end.length, 0);
  for (let i = 0; i < end.length; i++) place(i + 1, end[i]!, angles[i]![0]);
  const paths = angles.map(([a0, a1], i) => roundedSector(cx, cy, ring(depth[i]!), ring(depth[i]! + 1), a0, a1));
  const g = { cx, cy, ring, angles, paths };
  s.drawn.set(f, g);
  return g;
}

/** px a line of text has across a place `thick` px deep and `long` px along its arc, whose middle is at `angle`. */
function room(thick: number, long: number, angle: number): number {
  const [sin, cos] = [Math.abs(Math.sin((angle * Math.PI) / 180)), Math.abs(Math.cos((angle * Math.PI) / 180))];
  const across = (size: number, by: number, line: number): number => (size - LINE * line < 0 ? 0 : by < 1e-6 ? Infinity : (size - LINE * line) / by);
  return Math.min(across(thick, sin, cos), across(long, cos, sin)) - 2 * GAP;
}

const SUNBURST: Kind<SunburstOptions<Row>, SunburstSeries> = {
  name: 'sunburst',
  coords: 'none',
  hit: 'shape',
  prepare: (specs, rows, ctx) => readTrees('sunburst', specs, rows, ctx),
  draw(s, f) {
    const paint = (i: number) => (s.spec.options.colorMap && !leaf(s, i) ? PARENT : { fill: s.fills[i]!, stroke: SURFACE, strokeWidth: 1 });
    return geometry(s, f).paths.flatMap((d, i) => (d.length === 0 ? [] : [{ kind: 'path' as const, d, ...paint(i), item: { series: s.spec.slot, index: i } }]));
  },
  labels(s, f) {
    const { cx, cy, ring, angles, paths } = geometry(s, f);
    const { options } = s.spec;
    return angles.flatMap(([a0, a1], i): PlotText[] => {
      if (paths[i]!.length === 0) return [];
      const d = s.forest.depth[i]!;
      const [inner, outer, middle] = [ring(d), ring(d + 1), (a0 + a1) / 2];
      // A lone top-level node without a hole is a disc, with its name in the middle.
      const disc = inner === 0 && a1 - a0 > 359.9;
      const at = disc ? 0 : (inner + outer) / 2;
      const text = cut(labelOf(s, i), disc ? 2 * outer - 4 * GAP : room(outer - inner, ((a1 - a0) * Math.PI * at) / 180, middle), f.measure);
      const [x, y] = polar(cx, cy, at, middle);
      return text ? [{ kind: 'text', x, y, text, anchor: 'middle', baseline: 'central', ...(!(options.colorMap && !leaf(s, i)) && { fill: ink(f.color(s.fills[i]!)) }) }] : [];
    });
  },
  points(s, f) {
    const g = geometry(s, f);
    const edges = (i: number): [number, number] => [g.ring(s.forest.depth[i]!), g.ring(s.forest.depth[i]! + 1)];
    return {
      ...treePoints(s, (i) => sectorBox(g.cx, g.cy, ...edges(i), ...g.angles[i]!)),
      // A node without a value has a spoke where it would start, so the cursor still shows its place.
      shape: (i) => (g.paths[i]!.length > 0 ? g.paths[i]! : ['M', ...polar(g.cx, g.cy, edges(i)[0], g.angles[i]![0]), 'L', ...polar(g.cx, g.cy, edges(i)[1], g.angles[i]![0])]),
    };
  },
  ...TREE,
};

/**
 * A sunburst: nodes of a hierarchy, read from one row each through `node` and `parent`, as rings from the top level
 * out, each node over the angle of its share of the total. Nodes take their top-level node's color, or leaves `colorMap`'s.
 */
export const sunburst = <R>(options: SunburstOptions<R>): Series<R> => series(SUNBURST, options as unknown as SunburstOptions<Row>);
