import type { Id } from '@flowact/data';
import { sceneColor } from '@flowact/dom/internal';
import { layoutText, type MissingGlyph, type Scene, type SceneItem, type SceneOptions, type SceneText, type TextLine } from '@flowact/export';
import type { GraphEdge, Point } from './contract.ts';
import { beforePort, portOf, portPoint, type NodeBox } from './layout.ts';
import { STATE } from './state.ts';
import type { Graph } from './view/graph.ts';

/**
 * `graphScene` options. `theme` names the screen's `--fs-graph-*` CSS variables. `title` defaults to the graph's
 * `label`. `visible` is not drawn yet: the scene is always the whole graph.
 */
export interface GraphSceneOptions<R = unknown> extends SceneOptions {
  /** Draws a node in its box, scene px, in place of its `nodeText`, as the `node` factory does on screen. */
  readonly node?: (id: Id, record: R, box: NodeBox) => readonly SceneItem[];
}

/** The screen's CSS variables (view/graph.ts STYLE) and their values when the page sets none, white written out. */
const THEME = {
  '--fs-graph-text': '#262626',
  '--fs-graph-edge': '#626f86',
  '--fs-graph-node': '#fdfdfd',
  '--fs-graph-rule': '#d9d9d9',
  '--fs-graph-container': '#f2f2f2',
  '--fs-graph-critical': '#c9372c',
} as const;
/** The shared theme token each variable falls back to in STYLE when the page sets no variable. */
const TOKEN: Record<keyof typeof THEME, string> = {
  '--fs-graph-text': '--fs-fg',
  '--fs-graph-edge': '--fs-time-dependency',
  '--fs-graph-node': '--fs-card-bg',
  '--fs-graph-rule': '--fs-border',
  '--fs-graph-container': '--fs-muted',
  '--fs-graph-critical': '--fs-time-critical',
};
/** The screen's sizes, which its CSS holds as numbers: node and table text, borders, edge strokes, corners. */
const NODE_PX = 13;
const TABLE_PX = 12;
/** Line box of text the screen sets in `line-height: normal`, as a factor of the font size. */
const NORMAL_LINE = 1.25;
/** The card corner, `min(var(--fs-radius-card, 12px), 12px)`. */
const RADIUS = 12;
const EDGE_WIDTH = 1.5;
const CRITICAL_EDGE = 2;
/** The critical node's leading bar, its `::before`: 3 px wide, 3 px in from the start, 8 px from top and bottom. */
const BAR = { inset: 3, width: 3, block: 8, radius: 2 };
/** The `fs-graph-arrow` markers: `markerWidth` and `markerHeight` 8 px, tip on the last point. */
const ARROW = 8;
/** The collapsed group's offset outline, its `box-shadow` offset. */
const STACK = 3;
/** A table row: 2 px padding above and below, a line box, the 1 px rule; 8 px padding at each side. */
const ROW_PX = 20;
/** A port's circle and its border. */
const PORT = { size: 10, border: 2 };
const CELL_PAD = 8;
const GAP_PX = 8;
const CRITICAL = 'critical';

/** A path number at the screen's precision, which a sum of two may not keep: `d` takes no exponent form. */
const at2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * The graph view as a scene of the whole graph, nodes off screen included, with
 * collapsed groups collapsed: containers and swimlane bands first, then the edges with the screen's arrow heads, then
 * the nodes, as the screen stacks them, at the layout's boxes and paths; then the table alternative as a table. A node
 * shows `options.node`, else its `nodeText` name and values, else its id, wrapped and cut to its box. PERT critical
 * nodes and edges (the `critical` mark) take the screen's leading bar, stroke and head color. In an `rtl` graph the scene
 * mirrors as the screen does. Zoom, scroll, focus, handles and collapse buttons are not drawn. Must be called where the
 * graph is, in a browser.
 */
export function graphScene<R>(graph: Graph<R>, options: GraphSceneOptions<R>): Scene {
  const state = STATE.get(graph as Graph<unknown>);
  if (!state) throw new TypeError('graphScene takes a graph made by createGraph');
  if (options.visible) throw new RangeError('graphScene draws the whole graph; visible is not supported yet');
  const [scene, collapsed, rtl, msgs, view, nameOf, linksOf, endOf, before, root] = state();
  const { fonts } = options;
  const [font] = fonts;
  if (!font) throw new RangeError('graphScene needs at least one font');
  const theme = options.theme ?? 'screen';
  const css = theme === 'screen' ? root.ownerDocument.defaultView?.getComputedStyle(root) : undefined;
  const plain = sceneColor(root);
  const read = (name: string): string => (css ? plain(css.getPropertyValue(name).trim()) : '');
  const color = (name: keyof typeof THEME): string => (typeof theme === 'function' ? theme(name) : read(name) || read(TOKEN[name])) || THEME[name];
  const radiusToken = parseFloat(read('--fs-radius-card'));
  const corner = Number.isNaN(radiusToken) ? RADIUS : Math.min(radiusToken, RADIUS);
  const { locale, label, marks } = view;
  const missing: MissingGlyph[] = [];
  const lay = (s: string, size: number, maxWidth?: number): readonly TextLine[] => {
    const laid = layoutText(s, fonts, { size, ...(maxWidth !== undefined && { maxWidth }), ...(locale !== undefined && { locale }) });
    missing.push(...laid.missing);
    return laid.lines;
  };
  /** The baseline of text of `size` in a line box of `size * NORMAL_LINE` from `top`. */
  const baseline = (top: number, size: number): number => top + (size * NORMAL_LINE) / 2 + (size * (font.ascent + font.descent)) / (2 * font.unitsPerEm);
  const text = (line: TextLine, x: number, y: number, size: number, weight: SceneText['weight'], anchor: SceneText['anchor']): SceneText => ({
    kind: 'text',
    x,
    y,
    text: line.text,
    size,
    weight,
    fill: color('--fs-graph-text'),
    anchor,
    width: line.width,
    runs: line.runs,
  });

  // The table alternative's cells, laid out first: its widest row may widen the scene. Rows as the screen fills them.
  const ids = [...scene.order.keys()].sort((a, b) => (before(a, b) ? -1 : before(b, a) ? 1 : 0));
  ids.push(...(view.undrawn?.() ?? []));
  const texts = ids.map((id) => view.nodeText?.(id));
  const withValues = texts.some((t) => t?.values !== undefined);
  const list = new Intl.ListFormat(locale, { type: 'unit', style: 'short' });
  const rows = [
    [msgs.node, ...(withValues ? [msgs.values] : []), msgs.incoming, msgs.outgoing],
    ...ids.map((id, i) => {
      const l = linksOf(id);
      const ends = (es: readonly GraphEdge[]): string => list.format(es.map((e) => msgs.end(endOf(e, id))));
      return [nameOf(id), ...(withValues ? [texts[i]?.values ?? ''] : []), ends(l.in), ends(l.out)];
    }),
  ];
  const laid = rows.map((r) => r.map((s) => lay(s, TABLE_PX)[0]!));
  const columns: number[] = [];
  for (const r of laid) r.forEach((l, c) => (columns[c] = Math.max(columns[c] ?? 0, l.width + 2 * CELL_PAD)));
  const tableWidth = columns.reduce((a, w) => a + w, 0);

  const { layout, origin } = scene;
  const W = Math.max(layout.width, tableWidth);
  /** A table x laid out left to right, as a box's start edge or a text's anchor: mirrored in `rtl`. */
  const mx = (x: number, w = 0): number => (rtl ? W - x - w : x);
  // In `rtl` the screen draws layout x from the right edge of the drawing, which sits at the scene's right edge.
  const fx = (x: number, w = 0): number => (rtl ? W - (x + origin.x) - w : x + origin.x);
  const box = (b: NodeBox): NodeBox => ({ x: fx(b.x, b.width), y: b.y + origin.y, width: b.width, height: b.height });
  const point = (p: Point): [number, number] => [at2(fx(p.x)), at2(p.y + origin.y)];

  const containers: SceneItem[] = [];
  const nodes: SceneItem[] = [];
  const drawn = [...scene.order.keys()];
  // Containers under the edges, outer ones first, as their negative `z-index` stacks them.
  for (const id of drawn.filter((id) => scene.containers.has(id)).sort((a, b) => scene.containers.get(a)!.z - scene.containers.get(b)!.z)) containers.push(...node(id));
  for (const id of drawn) if (!scene.containers.has(id)) nodes.push(...node(id));

  /** Node `id` as the screen draws it: its stacked outline when collapsed, its box, then its content cut to the box. */
  function node(id: Id): SceneItem[] {
    const b = box(layout.nodes.get(id)!);
    const lane = scene.containers.get(id)?.lane;
    const critical = marks?.node?.(id).includes(CRITICAL);
    // A CSS border lies inside the box; a scene stroke is centered on its rect, so the rect is inset by half of it.
    const border = 1;
    const radius = lane ? 0 : corner;
    const rect = (x: number, y: number, fill: string, stroke: string, width: number): SceneItem => ({
      kind: 'rect',
      x: x + width / 2,
      y: y + width / 2,
      width: b.width - width,
      height: b.height - width,
      fill,
      stroke,
      strokeWidth: width,
      ...(radius && { radius: radius - width / 2 }),
    });
    const items: SceneItem[] = [];
    if (scene.groups.has(id) && collapsed.has(id)) items.push(rect(b.x + STACK, b.y + STACK, color('--fs-graph-node'), color('--fs-graph-rule'), 1));
    items.push(rect(b.x, b.y, color(scene.containers.has(id) ? '--fs-graph-container' : '--fs-graph-node'), color('--fs-graph-rule'), border));
    const inner: NodeBox = { x: b.x + border, y: b.y + border, width: b.width - 2 * border, height: b.height - 2 * border };
    // The bar sits in the padding at the inline start, which `rtl` puts on the right.
    const bar: SceneItem[] = critical
      ? [{ kind: 'rect', x: rtl ? inner.x + inner.width - BAR.inset - BAR.width : inner.x + BAR.inset, y: inner.y + BAR.block, width: BAR.width, height: inner.height - 2 * BAR.block, fill: color('--fs-graph-critical'), radius: BAR.radius }]
      : [];
    let content: readonly SceneItem[];
    if (options.node) content = options.node(id, view.store.get(id) as R, inner);
    else {
      const t = view.nodeText?.(id);
      const lines = [t?.name ?? String(id), ...(t?.values === undefined ? [] : [t.values])].flatMap((s) => lay(s, NODE_PX, inner.width));
      const x = rtl ? inner.x + inner.width : inner.x;
      content = lines.map((l, i) => text(l, x, baseline(inner.y + i * NODE_PX * NORMAL_LINE, NODE_PX), NODE_PX, 400, 'start'));
    }
    if (content.length + bar.length > 0) items.push({ kind: 'clip', ...inner, items: [...bar, ...content] });
    return items;
  }

  // The ports over the nodes, as the screen stacks them.
  for (const [id, list] of scene.ports) for (const p of list) {
    const [x, y] = point(portPoint(layout.nodes.get(id)!, p)), size = PORT.size - PORT.border;
    nodes.push({ kind: 'rect', x: x - size / 2, y: y - size / 2, width: size, height: size, radius: size / 2, fill: color('--fs-graph-node'), stroke: color('--fs-graph-edge'), strokeWidth: PORT.border });
  }

  const edges: SceneItem[] = [];
  /** One head for ends merged into one point, as on screen: by point and marks. */
  const heads = new Set<string>();
  for (const [id, path] of layout.edges) {
    const critical = marks?.edge?.(id).includes(CRITICAL);
    const width = critical ? CRITICAL_EDGE : EDGE_WIDTH;
    const e = scene.edges.get(id);
    const xy = (e && portOf(scene.ports.get(e.target), e.targetPort) ? beforePort(path.points) : path.points).map(point);
    edges.push({ kind: 'path', d: xy.map(([x, y], i) => `${i ? 'L' : 'M'} ${x} ${y}`).join(' '), stroke: color(critical ? '--fs-graph-critical' : '--fs-graph-edge'), strokeWidth: width });
    // The head as the screen's marker draws it, filled in the edge's color. A hierarchy line has none, as on screen.
    const [tx, ty] = xy.at(-1)!;
    const from = xy.findLast(([x, y]) => x !== tx || y !== ty), head = `${tx} ${ty} ${marks?.edge?.(id).join(' ')}`;
    if (!from || heads.has(head) || scene.lines.has(id)) continue;
    heads.add(head);
    const len = Math.hypot(tx - from[0], ty - from[1]);
    const [ux, uy] = [(tx - from[0]) / len, (ty - from[1]) / len];
    const [bx, by] = [tx - ux * ARROW, ty - uy * ARROW];
    const [nx, ny] = [(-uy * ARROW) / 2, (ux * ARROW) / 2];
    edges.push({ kind: 'path', d: `M ${at2(bx + nx)} ${at2(by + ny)} L ${tx} ${ty} L ${at2(bx - nx)} ${at2(by - ny)} Z`, fill: color(critical ? '--fs-graph-critical' : '--fs-graph-edge') });
  }

  // The table under the figure, as the screen's table alternative: a caption when the graph has a label, the head, then
  // a row per node in reading order, the undrawn ones last.
  const figureBottom = layout.height;
  const top = figureBottom + GAP_PX;
  const y0 = label === undefined ? top : top + ROW_PX;
  const xs = columns.map((_, c) => columns.slice(0, c).reduce((a, w) => a + w, 0));
  const textY = (y: number): number => baseline(y + (ROW_PX - TABLE_PX * NORMAL_LINE) / 2, TABLE_PX);
  const bottoms: number[] = [];
  const table = laid.map((cells, r): SceneItem => {
    const y = y0 + r * ROW_PX;
    bottoms.push(y + ROW_PX);
    const header = (c: number): boolean => r === 0 || c === 0;
    return {
      kind: 'group',
      role: 'row',
      items: [
        ...cells.map((l, c): SceneItem => ({ kind: 'group', role: header(c) ? 'header' : 'cell', items: l.text ? [text(l, mx(xs[c]! + CELL_PAD), textY(y), TABLE_PX, header(c) ? 700 : 400, 'start')] : [] })),
        { kind: 'group', role: 'artifact', items: [{ kind: 'line', x1: mx(0, tableWidth), y1: y + ROW_PX - 0.5, x2: mx(0, tableWidth) + tableWidth, y2: y + ROW_PX - 0.5, stroke: color('--fs-graph-rule'), strokeWidth: 1 }] },
      ],
    };
  });
  const caption = label === undefined ? undefined : lay(label, TABLE_PX)[0];
  return {
    width: W,
    height: bottoms.at(-1)!,
    direction: rtl ? 'rtl' : 'ltr',
    lang: locale ?? new Intl.DateTimeFormat().resolvedOptions().locale,
    title: options.title ?? label ?? '',
    fonts,
    items: [
      { kind: 'group', role: 'figure', ...(label !== undefined && { name: label }), items: [...containers, ...edges, ...nodes] },
      ...(caption?.text ? [{ kind: 'group', role: 'paragraph', items: [text(caption, mx(0), textY(top), TABLE_PX, 600, 'start')] } as const] : []),
      { kind: 'group', role: 'table', ...(label !== undefined && { name: label }), items: table },
    ],
    bands: { rows: [figureBottom, ...(label === undefined ? [] : [y0]), ...bottoms], columns: xs.slice(1).map((x) => mx(x)).sort((a, b) => a - b) },
    repeat: { top: 0, start: 0 },
    missing,
  };
}
