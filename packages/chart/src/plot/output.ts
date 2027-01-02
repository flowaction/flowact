import { layoutText, type MissingGlyph, type Scene, type SceneItem, type SceneOptions, type SceneText } from '@flowact/export';
import { colors } from '../parts/color.ts';
import { at2, type Mark, type PathData, type PlotPaint } from './draw.ts';
import type { LegendItem } from './layout.ts';
import type { Plot } from './plot.ts';
import { PLOT_STATE, type PlotState } from './state.ts';

/**
 * `plotScene` options. `theme` names the `--fs-chart-*` CSS variables. `title` defaults to the plot's label. `visible`
 * changes nothing: the scene already draws what the screen shows.
 */
export type PlotSceneOptions = SceneOptions;

// The screen's colors (svg.ts, parts/style.ts), with white written out: the PDF writer reads #rrggbb only.
const TEXT = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';
const AXIS = 'var(--fs-chart-axis,var(--fs-border-strong,#94a3b8))';
const RULE = 'var(--fs-chart-rule,var(--fs-border,#e2e8f0))';
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#ffffff))';
/** px of a draw list text without a size, of the legend and table text, and of the gaps the screen's legend keeps. */
const PLOT_PX = 11;
const BOX_PX = 12;
const PAD_PX = 4;
/** A legend line, its swatch, a table row, its cell padding, and the gap between the figure and each table. */
const LINE_PX = 16;
const SWATCH_PX = 10;
const ROW_PX = 20;
const CELL_PAD = 8;
const GAP_PX = 8;
/** `plotLegend`'s line swatch, and its ramp's least width, the gap under it, its tick line, and the least gap between ticks. */
const LINE_SWATCH = [14, 2] as const;
const RAMP_PX = 120;
const RAMP_GAP = 2;
const TICK_LINE = 14;
const TICK_GAP = 8;
const HEX6 = /^#[\da-f]{6}$/i;
const HEX3 = /^#([\da-f])([\da-f])([\da-f])$/i;
/** A quarter circle's Bézier control distance over its radius. */
const KAPPA = 0.5522847498;

/**
 * The plot as a scene of what its screen draws now: the legend, the image of the last draw's size with the same marks
 * in the same layers, then each data table as a table. The draw is made again with text measured in `fonts`, so a label
 * that does not fit them is left out as the screen leaves out one that does not fit its font. A canvas plot's series
 * are scene items as an svg plot's are. In an `rtl` host the scene mirrors as the screen does. The keyboard cursor, the
 * loading text, and animation frames are not drawn. Must be called where the plot is, in a browser.
 */
export function plotScene<R>(plot: Plot<R>, options: PlotSceneOptions): Scene {
  const state = PLOT_STATE.get(plot);
  if (!state) throw new TypeError('plotScene takes a plot made by createPlot');
  return stateScene(state(), options);
}

/** `plotScene` of a plot's state, without the DOM unless `theme` is `'screen'`. */
export function stateScene(state: PlotState, options: PlotSceneOptions): Scene {
  const { width, height, rtl, locale } = state;
  const { fonts } = options;
  const [font] = fonts;
  if (!font) throw new RangeError('plotScene needs at least one font');
  const theme = colors(options.theme ?? 'screen', state.root);
  // The PDF writer reads #rrggbb and rgb() only; a canvas writes any CSS color so, and without a DOM #rgb is spelled out.
  const css = state.root?.ownerDocument.createElement('canvas').getContext('2d');
  const color = (value: string): string => {
    const c = theme(value);
    if (HEX6.test(c)) return c;
    if (css) {
      css.fillStyle = '#000000';
      css.fillStyle = c;
      return css.fillStyle as string;
    }
    return c.replace(HEX3, '#$1$1$2$2$3$3');
  };
  const missing = new Map<number, MissingGlyph>();
  const layout = (s: string, size: number) => layoutText(s, fonts, { size, locale }).lines[0];
  const measure = (s: string, size = PLOT_PX): number => layout(s, size)?.width ?? 0;
  /** The baseline of text of `size` centered on `y`. */
  const central = (y: number, size: number): number => y + (size * (font.ascent + font.descent)) / (2 * font.unitsPerEm);
  // A scene's start anchor is its right edge in rtl; a draw list's are left and right (svg.ts).
  const side = (a: SceneText['anchor']): SceneText['anchor'] => (!rtl || a === 'middle' ? a : a === 'start' ? 'end' : 'start');
  const text = (s: string, x: number, y: number, size: number, weight: SceneText['weight'], anchor: SceneText['anchor'], fill = TEXT): SceneText | undefined => {
    const laid = layoutText(s, fonts, { size, locale });
    const line = laid.lines[0];
    if (!line?.text) return undefined;
    for (const m of laid.missing) if (!missing.has(m.codePoint)) missing.set(m.codePoint, m);
    return { kind: 'text', x, y, text: line.text, size, weight, fill: color(fill), anchor, width: line.width, runs: line.runs };
  };

  const drawn = width > 0 && height > 0 ? state.draw(measure, color) : undefined;
  const tables = state.tables().map((t) => {
    const rows = [t.rows.head, ...Array.from({ length: t.rows.length }, (_, i) => t.rows.row(i))];
    const laid = rows.map((r) => r.map((s) => layout(s, BOX_PX)?.width ?? 0));
    const columns: number[] = [];
    for (const r of laid) r.forEach((w, c) => (columns[c] = Math.max(columns[c] ?? 0, w + 2 * CELL_PAD)));
    return { caption: t.caption, rows, columns, width: columns.reduce((a, w) => a + w, 0) };
  });
  const W = Math.max(width, ...tables.map((t) => t.width));
  /** An x laid out left to right in the scene: mirrored in `rtl`, as a box's start edge or a text's anchor. */
  const mx = (x: number, w = 0): number => (rtl ? W - x - w : x);

  // The legend as the screen draws it. The plain list gives each item a square swatch and its text. A `plotLegend` legend
  // draws a line series' swatch as a line, a continuous color map as its ramp with ticks under it, and a toggle's hidden
  // item with a hollow ring in its color. Items wrap as the screen's flex row does, at the plot's width, each
  // centered in its line but a ramp, which hangs from the line's top.
  const plug = state.legendPlug;
  const tickWidths = (ticks: readonly string[]): number[] => ticks.map((t) => measure(t));
  const sizeOf = ({ entry }: LegendItem): readonly [number, number] => {
    if (plug && entry.ramp) {
      const ws = tickWidths(entry.ramp.ticks);
      return [Math.max(RAMP_PX, ws.reduce((a, w) => a + w + TICK_GAP, -TICK_GAP)), SWATCH_PX + RAMP_GAP + TICK_LINE];
    }
    return [(plug && entry.swatch === 'line' ? LINE_SWATCH[0] : SWATCH_PX) + PAD_PX + measure(entry.text, BOX_PX), LINE_PX];
  };
  const entryItems = ({ entry, toggle, shown }: LegendItem, x: number, w: number, y: number, h: number): SceneItem[] => {
    const ramp = plug && entry.ramp;
    if (ramp) {
      // The screen's ticks row spreads its ticks from end to end (space-between).
      const ws = tickWidths(ramp.ticks);
      const gap = ws.length > 1 ? (w - ws.reduce((a, t) => a + t, 0)) / (ws.length - 1) : 0;
      const step = w / ramp.colors.length;
      let tx = x;
      return [
        { kind: 'group', role: 'figure', name: entry.text, items: ramp.colors.map((c, k): SceneItem => ({ kind: 'rect', x: mx(x + k * step, step), y, width: step, height: SWATCH_PX, fill: color(c) })) },
        ...ramp.ticks.flatMap((t, k) => {
          const at = text(t, mx(tx), central(y + SWATCH_PX + RAMP_GAP + TICK_LINE / 2, PLOT_PX), PLOT_PX, 400, 'start');
          tx += ws[k]! + gap;
          return at ? [at] : [];
        }),
      ];
    }
    const [sw, sh] = plug && entry.swatch === 'line' ? LINE_SWATCH : [SWATCH_PX, SWATCH_PX];
    const mid = y + h / 2;
    const off = plug?.toggle && toggle && !shown;
    const paint = off ? { stroke: color(entry.fill ?? TEXT), strokeWidth: 1.5 } : entry.fill === undefined ? { fill: color(SURFACE), stroke: color(AXIS), strokeWidth: 1 } : { fill: color(entry.fill) };
    const tx = x + sw + PAD_PX;
    const label = text(entry.text, mx(tx), central(mid, BOX_PX), BOX_PX, 400, 'start');
    return [
      { kind: 'rect', x: mx(x, sw), y: mid - sh / 2, width: sw, height: sh, radius: sh / 2, ...paint },
      ...(label ? [label] : []),
    ];
  };
  const legend: SceneItem[] = [];
  let line: { readonly item: LegendItem; readonly x: number; readonly w: number; readonly h: number }[] = [];
  let lx = 0;
  let ly = 0;
  const flush = (): void => {
    const h = Math.max(...line.map((p) => p.h));
    for (const p of line) legend.push(...entryItems(p.item, p.x, p.w, ly, h));
    [line, lx, ly] = [[], 0, ly + h + PAD_PX];
  };
  for (const item of state.legend) {
    const [w, h] = sizeOf(item);
    if (lx > 0 && lx + w > (width || W)) flush();
    line.push({ item, x: lx, w, h });
    lx += w + 3 * PAD_PX;
  }
  if (line.length > 0) flush();
  const top = ly;
  const dx = rtl ? W - width : 0;
  const X = (x: number): number => dx + at2(x);
  /** Where the image's top is: the strips under it go on from its bottom. */
  let dy = top;
  const Y = (y: number): number => dy + at2(y);
  const d = (path: PathData): string => {
    let n = 0;
    return path.map((v) => (typeof v === 'string' ? ((n = 0), v) : at2(n++ % 2 === 0 ? X(v) : Y(v)))).join(' ');
  };
  const paint = (m: PlotPaint) => ({
    ...(m.fill !== undefined && { fill: color(m.fill) }),
    ...(m.stroke !== undefined && { stroke: color(m.stroke), strokeWidth: m.strokeWidth ?? 1 }),
    ...(m.dash && { dash: m.dash }),
    ...(m.opacity !== undefined && { opacity: m.opacity }),
  });
  const circle = (cx: number, cy: number, r: number): string => {
    const [x, y, k] = [X(cx), Y(cy), r * KAPPA];
    const n = (v: number): number => at2(v);
    return `M ${n(x + r)} ${n(y)} C ${n(x + r)} ${n(y + k)} ${n(x + k)} ${n(y + r)} ${n(x)} ${n(y + r)} C ${n(x - k)} ${n(y + r)} ${n(x - r)} ${n(y + k)} ${n(x - r)} ${n(y)} C ${n(x - r)} ${n(y - k)} ${n(x - k)} ${n(y - r)} ${n(x)} ${n(y - r)} C ${n(x + k)} ${n(y - r)} ${n(x + r)} ${n(y - k)} ${n(x + r)} ${n(y)} Z`;
  };
  /** A draw list mark as scene items at the same place with the same paint, moved to the image's place in the scene. */
  const items = (m: Mark): SceneItem[] => {
    switch (m.kind) {
      case 'rect':
        return [{ kind: 'rect', x: X(m.x), y: Y(m.y), width: at2(m.width), height: at2(m.height), ...(m.radius !== undefined && { radius: at2(m.radius) }), ...paint(m) }];
      case 'line':
        return m.stroke === undefined ? [] : [{ kind: 'line', x1: X(m.x1), y1: Y(m.y1), x2: X(m.x2), y2: Y(m.y2), stroke: color(m.stroke), strokeWidth: m.strokeWidth ?? 1, ...(m.dash && { dash: m.dash }), ...(m.opacity !== undefined && { opacity: m.opacity }) }];
      case 'path':
        return [{ kind: 'path', d: d(m.d), ...paint(m) }];
      case 'circle':
        return [{ kind: 'path', d: circle(m.cx, m.cy, at2(m.r)), ...paint(m) }];
      case 'text': {
        const size = m.size ?? PLOT_PX;
        const t = text(m.text, X(m.x), m.baseline === 'central' ? central(Y(m.y), size) : Y(m.y), size, m.weight ?? 400, side(m.anchor), m.fill);
        return t ? [t] : [];
      }
      case 'clip':
        return [{ kind: 'clip', x: X(m.x), y: Y(m.y), width: at2(m.width), height: at2(m.height), items: m.items.flatMap(items) }];
      case 'dots': {
        const fill = color(m.fill);
        const opacity = m.opacity === undefined ? {} : { opacity: m.opacity };
        return Array.from(m.xs, (x, i): SceneItem => {
          const s = at2(typeof m.size === 'number' ? m.size : m.size[i]!);
          const y = m.ys[i]!;
          return m.shape === 'square' ? { kind: 'rect', x: X(x - s / 2), y: Y(y - s / 2), width: s, height: s, fill, ...opacity } : { kind: 'path', d: circle(x, y, s / 2), fill, ...opacity };
        });
      }
    }
  };
  const figure = drawn ? drawn.marks.flatMap(items) : [];
  let figureBottom = top + height;
  // The overview strips, under the image as on screen. They repeat what it shows, so a reader skips them.
  const strips = (drawn && !drawn.empty ? (state.strips?.() ?? []) : []).map((s): SceneItem => {
    dy = figureBottom + PAD_PX - s.y;
    figureBottom += PAD_PX + s.height;
    return { kind: 'group', role: 'artifact', items: s.marks.flatMap(items) };
  });

  // Each table under the figure, as the screen's data tables: a caption, the head, then a row per point.
  let y = figureBottom;
  const rowBottoms: number[] = [];
  const columnEdges = new Set<number>();
  const after = tables.flatMap(({ caption, rows, columns, width: tableWidth }) => {
    const y0 = y + GAP_PX;
    const xs = columns.map((_, c) => columns.slice(0, c).reduce((a, w) => a + w, 0));
    for (const x of xs) columnEdges.add(mx(x));
    const named = text(caption, mx(0), central(y0 + ROW_PX / 2, BOX_PX), BOX_PX, 600, 'start');
    rowBottoms.push(y0 + ROW_PX);
    const body = rows.map((cells, r): SceneItem => {
      const ry = y0 + (r + 1) * ROW_PX;
      rowBottoms.push(ry + ROW_PX);
      // A head cell, or a row's first cell when the row has values: what the screen writes as `th`.
      const header = (c: number): boolean => r === 0 || (c === 0 && cells.length > 1);
      return {
        kind: 'group',
        role: 'row',
        items: [
          ...cells.map((s, c): SceneItem => {
            const start = c === 0;
            const t = text(s, mx(start ? xs[c]! + CELL_PAD : xs[c]! + columns[c]! - CELL_PAD), central(ry + ROW_PX / 2, BOX_PX), BOX_PX, header(c) ? 700 : 400, start ? 'start' : 'end');
            return { kind: 'group', role: header(c) ? 'header' : 'cell', items: t ? [t] : [] };
          }),
          { kind: 'group', role: 'artifact', items: [{ kind: 'line', x1: mx(0, tableWidth), y1: ry + ROW_PX, x2: mx(0, tableWidth) + tableWidth, y2: ry + ROW_PX, stroke: color(RULE), strokeWidth: 1 }] },
        ],
      };
    });
    y = y0 + (rows.length + 1) * ROW_PX;
    return [
      { kind: 'group', role: 'paragraph', items: named ? [named] : [] },
      { kind: 'group', role: 'table', name: caption, items: body },
    ] satisfies SceneItem[];
  });

  return {
    width: W,
    height: y,
    direction: rtl ? 'rtl' : 'ltr',
    lang: locale,
    title: options.title ?? state.name,
    fonts,
    items: [
      ...(legend.length > 0 ? [{ kind: 'group', role: 'paragraph', items: legend } as const] : []),
      { kind: 'group', role: 'figure', name: state.summary, items: figure },
      ...strips,
      ...after,
    ],
    bands: { rows: [...(top > 0 ? [top] : []), figureBottom, ...rowBottoms], columns: [...columnEdges].filter((x) => x > 0 && x < W).sort((a, b) => a - b) },
    repeat: { top: 0, start: 0 },
    missing: [...missing.values()],
  };
}
