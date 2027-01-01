import { seriesColor } from '../parts/color.ts';
import { numberOf, read, series, type Box, type Category, type Field, type Frame, type Kind, type PathData, type PlotText, type Series, type SeriesOptions, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { sankeyOrder, sankeyPlace, type SankeyAlign, type SankeyLinks, type SankeyOrder, type SankeyPlaced } from './sankey-layout.ts';
import { DEFAULT_SANKEY_MESSAGES, type SankeyMessages } from './sankey-messages.ts';

export type { SankeyAlign };

/** What a `labels` function reads of a node. */
export interface SankeyNode {
  readonly id: Category;
  readonly name: string;
  readonly incoming: number;
  readonly outgoing: number;
}

export interface SankeyOptions<R> extends SeriesOptions {
  /** Each row's link source node id, text or a finite number. A row without a source, a target, or a value draws no link. */
  readonly source: Field<R, Category>;
  readonly target: Field<R, Category>;
  /** Each row's link value, 0 or more. */
  readonly value: Field<R, number>;
  /** Node ids in their first order; nodes only in links follow in the order they first appear. Default none. */
  readonly nodes?: readonly Category[];
  /** A node's name in labels, tables, and announcements. Default the id, a number in the plot's locale. */
  readonly nodeLabel?: (node: Category) => string;
  /** px. Default 16. */
  readonly nodeWidth?: number;
  /** px between the nodes of a column, less when the gaps would take over half the height. Default 8. */
  readonly nodeGap?: number;
  /** Which column each node takes. Default `'justify'`. */
  readonly align?: SankeyAlign;
  /** Rounds that move each node toward its neighbours. Default 32. */
  readonly iterations?: number;
  /** A link's color: its source node's or its target node's. Default `'source'`. */
  readonly linkColor?: 'source' | 'target';
  /** Text beside each node: its name, its value (the larger of its totals in and out), both, or a function's text. Default `'name'`. */
  readonly labels?: 'name' | 'value' | 'both' | false | ((node: SankeyNode) => string);
  readonly messages?: Partial<SankeyMessages>;
}

type Row = Record<string, unknown>;

interface SankeySeries {
  readonly spec: Spec<SankeyOptions<Row>>;
  readonly links: SankeyLinks;
  readonly order: SankeyOrder;
  /** Per node by index. */
  readonly ids: readonly Category[];
  readonly names: readonly string[];
  readonly colors: readonly string[];
  /** The points: node indices column by column, top to bottom, then link indices by source and target point. */
  readonly nodes: readonly number[];
  readonly flows: readonly number[];
  /** Per node and per link by index, its point. */
  readonly nodeAt: Int32Array;
  readonly linkAt: Int32Array;
  /** Each link's row in the plot's `dataset`, by link index. A node comes from `nodes` or from the links at it, so it has none. */
  readonly rows: readonly number[];
  /** All link values added up, and those leaving nodes without links in. */
  readonly sum: number;
  readonly total: number;
  readonly messages: SankeyMessages;
  readonly plot: PlotMessages;
  readonly drawn: WeakMap<Frame, SankeyPlaced>;
}

/** px kept free around the nodes, for the keyboard cursor. */
const PAD = 4;
/** px between a node and its label. */
const SPACE = 6;
/** px a label takes in height. */
const LINE = 12;

const isCategory = (c: unknown): c is Category => typeof c === 'string' || numberOf(c) !== null;
const size = (s: SankeySeries, v: number): number => Math.max(s.order.incoming[v]!, s.order.outgoing[v]!);

function placed(s: SankeySeries, f: Frame): SankeyPlaced {
  const known = s.drawn.get(f);
  if (known) return known;
  const o = s.spec.options;
  const { area } = f;
  const box = { x: area.x + PAD, y: area.y + PAD, width: Math.max(0, area.width - 2 * PAD), height: Math.max(0, area.height - 2 * PAD) };
  const p = sankeyPlace(s.order, s.links, box, o.nodeWidth ?? 16, o.nodeGap ?? 8, o.iterations ?? 32);
  s.drawn.set(f, p);
  return p;
}

const nodeBox = (p: SankeyPlaced, v: number): Box => ({ x: p.x[v]!, y: p.y[v]!, width: p.width, height: p.height[v]! });
const outline = ({ x, y, width, height }: Box): PathData => ['M', x, y, 'L', x + width, y, 'L', x + width, y + height, 'L', x, y + height, 'Z'];

/** Link `e`'s top edge, left to right: where it leaves its source, each place it holds in a column, and where it arrives. */
function course(s: SankeySeries, p: SankeyPlaced, e: number): [number, number][] {
  const route = s.order.routes[e]!;
  const points: [number, number][] = [[p.x[route[0]!]! + p.width, p.sy[e]!]];
  for (const v of route.slice(1, -1)) points.push([p.x[v]!, p.y[v]!], [p.x[v]! + p.width, p.y[v]!]);
  points.push([p.x[route.at(-1)!]!, p.ty[e]!]);
  return points;
}

/**
 * Link `e` as a band as thick at every x: a curve across each gap between columns, level through each column it
 * crosses, and back along its bottom edge.
 */
function ribbon(s: SankeySeries, p: SankeyPlaced, e: number): PathData {
  const w = p.thickness[e]!;
  const top = course(s, p, e);
  const edge = (points: readonly [number, number][], dy: number): PathData =>
    points.flatMap(([x, y], i) => {
      if (i === 0) return [];
      const [px, py] = points[i - 1]!;
      return i % 2 === 1 ? ['C', (px + x) / 2, py + dy, (px + x) / 2, y + dy, x, y + dy] : ['L', x, y + dy];
    });
  const [x0, y0] = top[0]!;
  const [x1, y1] = top.at(-1)!;
  return ['M', x0, y0, ...edge(top, 0), 'L', x1, y1 + w, ...edge(top.toReversed(), w), 'Z'];
}

function linkBox(s: SankeySeries, p: SankeyPlaced, e: number): Box {
  const top = course(s, p, e);
  const ys = top.map(([, y]) => y);
  const [x, y] = [top[0]![0], Math.min(...ys)];
  return { x, y, width: top.at(-1)![0] - x, height: Math.max(...ys) + p.thickness[e]! - y };
}

const SANKEY: Kind<SankeyOptions<Row>, SankeySeries> = {
  name: 'sankey',
  coords: 'none',
  hit: 'shape',
  prepare(specs, rows, ctx) {
    if (specs.length > 1) throw new RangeError('a plot draws one sankey series');
    const number = new Intl.NumberFormat(ctx.locale);
    return specs.map((spec) => {
      const o = spec.options;
      const [width, gap, iterations] = [o.nodeWidth ?? 16, o.nodeGap ?? 8, o.iterations ?? 32];
      if (!(width > 0 && width < Infinity && gap >= 0 && gap < Infinity && Number.isInteger(iterations) && iterations >= 0)) {
        throw new RangeError(`sankey ${spec.id} needs a finite nodeWidth over 0, a finite nodeGap of 0 or more, and a whole number of iterations, 0 or more`);
      }
      const index = new Map<Category, number>();
      const ids: Category[] = [];
      const node = (c: Category): number => {
        if (!index.has(c)) index.set(c, ids.push(c) - 1);
        return index.get(c)!;
      };
      for (const c of o.nodes ?? []) node(c);
      const source: number[] = [];
      const target: number[] = [];
      const value: number[] = [];
      const linkRows: number[] = [];
      rows.forEach((row, i) => {
        const [from, to] = [read(o.source, row as Row, i), read(o.target, row as Row, i)];
        const v = numberOf(read(o.value, row as Row, i));
        if (!isCategory(from) || !isCategory(to) || v === null) return;
        if (v < 0) throw new RangeError(`sankey ${spec.id} has a negative value for the link from ${from} to ${to}`);
        source.push(node(from));
        target.push(node(to));
        value.push(v);
        linkRows.push(i);
      });
      const names = ids.map((c) => o.nodeLabel?.(c) ?? (typeof c === 'number' ? number.format(c) : c));
      const links = { nodes: ids.length, source, target, value };
      const order = sankeyOrder(links, o.align ?? 'justify');
      if ('cycle' in order) throw new RangeError(`sankey ${spec.id} has a cycle: ${order.cycle.map((v) => names[v]).join(' -> ')}`);
      const nodes = order.columns.flat().filter((v) => v < ids.length);
      const nodeAt = new Int32Array(ids.length);
      nodes.forEach((v, i) => (nodeAt[v] = i));
      const flows = value.map((_, e) => e).sort((a, b) => nodeAt[source[a]!]! - nodeAt[source[b]!]! || nodeAt[target[a]!]! - nodeAt[target[b]!]! || a - b);
      const linkAt = new Int32Array(value.length);
      flows.forEach((e, i) => (linkAt[e] = nodes.length + i));
      const into = new Set(target);
      return {
        spec,
        links,
        order,
        ids,
        names,
        colors: ids.map((_, k) => o.color ?? seriesColor(k)),
        nodes,
        flows,
        nodeAt,
        linkAt,
        rows: linkRows,
        sum: value.reduce((a, b) => a + b, 0),
        total: value.reduce((a, b, e) => (into.has(source[e]!) ? a : a + b), 0),
        messages: { ...DEFAULT_SANKEY_MESSAGES, ...ctx.parts?.sankey, ...o.messages },
        plot: ctx.messages,
        drawn: new WeakMap(),
      };
    });
  },
  extent: () => null,
  draw(s, f) {
    const p = placed(s, f);
    const slot = s.spec.slot;
    const colorOf = s.spec.options.linkColor === 'target' ? s.links.target : s.links.source;
    return [
      ...s.flows.map((e) => ({ kind: 'path' as const, d: ribbon(s, p, e), fill: s.colors[colorOf[e]!]!, opacity: 0.4, item: { series: slot, index: s.linkAt[e]! } })),
      ...s.nodes.map((v) => ({ kind: 'rect' as const, ...nodeBox(p, v), fill: s.colors[v]!, item: { series: slot, index: s.nodeAt[v]! } })),
    ];
  },
  labels(s, f) {
    const how = s.spec.options.labels ?? 'name';
    if (how === false) return [];
    const p = placed(s, f);
    const { area } = f;
    const columns = s.order.columns.length;
    // The free width between two columns, or beside a lone column.
    const room = (columns > 1 ? (area.width - 2 * PAD - p.width) / (columns - 1) - p.width : area.width - 2 * PAD - p.width) - 2 * SPACE;
    const out: PlotText[] = [];
    for (const column of s.order.columns) {
      let above = -Infinity;
      for (const v of column) {
        if (v >= s.ids.length) continue;
        const [name, value] = [s.names[v]!, s.spec.format(size(s, v))];
        const text = how === 'name' ? name : how === 'value' ? value : how === 'both' ? s.messages.label(name, value) : how({ id: s.ids[v]!, name, incoming: s.order.incoming[v]!, outgoing: s.order.outgoing[v]! });
        const y = Math.min(Math.max(p.y[v]! + p.height[v]! / 2, area.y + LINE / 2), area.y + area.height - LINE / 2);
        if (!text || y - above < LINE || f.measure(text) > room) continue;
        above = y;
        const right = p.x[v]! + p.width / 2 < area.x + area.width / 2;
        out.push({ kind: 'text', x: right ? p.x[v]! + p.width + SPACE : p.x[v]! - SPACE, y, text, anchor: right ? 'start' : 'end', baseline: 'central', halo: true });
      }
    }
    return out;
  },
  points(s, f): SeriesPoints {
    const p = placed(s, f);
    const { spec, plot, messages, links } = s;
    const count = s.nodes.length;
    const link = (i: number): number => s.flows[i - count]!;
    const value = (i: number): number => (i < count ? size(s, s.nodes[i]!) : links.value[link(i)]!);
    const label = (i: number): string => (i < count ? s.names[s.nodes[i]!]! : messages.link(s.names[links.source[link(i)]!]!, s.names[links.target[link(i)]!]!));
    const box = (i: number): Box => (i < count ? nodeBox(p, s.nodes[i]!) : linkBox(s, p, link(i)));
    return {
      // Links that carry nothing draw nothing, so the series reads as empty.
      length: s.sum > 0 ? count + s.flows.length : 0,
      head: [spec.label],
      label,
      values: (i) => [value(i)],
      text: (i) => [spec.format(value(i))],
      say: (i) => plot.point(spec.label, label(i), [i < count ? messages.flows(spec.format(s.order.incoming[s.nodes[i]!]!), spec.format(s.order.outgoing[s.nodes[i]!]!)) : spec.format(value(i))]),
      box,
      shape: (i) => (i < count ? outline(box(i)) : ribbon(s, p, link(i))),
      key: (i) => i,
      // A node is named by the `nodes` option or by the links at it, so only a link has one row.
      row: (i) => (i < count ? undefined : s.rows[link(i)]!),
    };
  },
  tables(s) {
    const { spec, messages, order, links, names } = s;
    return [
      {
        caption: messages.nodeTable(spec.label),
        rows: { head: [messages.node, messages.incoming, messages.outgoing], length: s.nodes.length, row: (i) => [names[s.nodes[i]!]!, spec.format(order.incoming[s.nodes[i]!]!), spec.format(order.outgoing[s.nodes[i]!]!)] },
        values: (i) => [names[s.nodes[i]!]!, order.incoming[s.nodes[i]!]!, order.outgoing[s.nodes[i]!]!],
      },
      {
        caption: messages.linkTable(spec.label),
        rows: { head: [messages.source, messages.target, spec.label], length: s.flows.length, row: (i) => [names[links.source[s.flows[i]!]!]!, names[links.target[s.flows[i]!]!]!, spec.format(links.value[s.flows[i]!]!)] },
        values: (i) => [names[links.source[s.flows[i]!]!]!, names[links.target[s.flows[i]!]!]!, links.value[s.flows[i]!]!],
      },
    ];
  },
  legend: () => [],
  describe: (s) => s.messages.describe(s.spec.label, s.nodes.length, s.flows.length, s.spec.format(s.total)),
};

/**
 * A sankey diagram of the links in the dataset's rows: nodes in columns from their sources to their targets, each as
 * tall as the larger of its totals in and out, and each link a band as thick as its value. Links must not form a cycle.
 */
export const sankey = <R>(options: SankeyOptions<R>): Series<R> => series(SANKEY, options as unknown as SankeyOptions<Row>);
