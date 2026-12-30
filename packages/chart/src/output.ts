import { layoutText, type MissingGlyph, type Scene, type SceneItem, type SceneOptions, type SceneText, type TextLayout, type TextLine } from '@flowact/export';
import type { Chart } from './chart.ts';
import { DEFAULT_MESSAGES, type ChartMessages } from './messages.ts';
import { colors } from './parts/color.ts';
import { sparkBars, sparkCoords, type SparklineOptions, type SparkPoint } from './sparkline.ts';
import { STATE, type Plot } from './state.ts';

/**
 * `chartScene` options. `theme` names the `--fs-chart-*` CSS variables. `title` defaults to the chart's name, its `label`
 * or `messages.chart`. `visible` changes nothing: the scene already draws the range the screen shows.
 */
export type ChartSceneOptions = SceneOptions;

export interface SparklineSceneOptions {
  /** `'rtl'` runs time from right to left, as a sparkline in an `rtl` element does. Default `'ltr'`. */
  readonly direction?: 'ltr' | 'rtl';
  /** Default `'default'`: a sparkline has no root to read CSS variables on. */
  readonly theme?: Exclude<SceneOptions['theme'], 'screen'>;
  /** The BCP 47 locale of the numbers in the figure's name. Default: the runtime's. */
  readonly locale?: string;
  /** Only `trend` and `noValue` are read. */
  readonly messages?: Partial<ChartMessages>;
  /** `line` (default), or `bar`, as `sparkline` draws it. */
  readonly shape?: SparklineOptions['shape'];
  /** Fills under the line, as `sparkline` does. A `bar` sparkline ignores it. Default false. */
  readonly area?: boolean;
}

/** The box a sparkline is drawn in, in scene px. */
export interface SparklineBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

// The screen's colors (chart.ts STYLE), with white written out: the PDF writer reads #rrggbb only.
const TEXT = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';
const AXIS = 'var(--fs-chart-axis,var(--fs-border-strong,#94a3b8))';
const RULE = 'var(--fs-chart-rule,var(--fs-border,#e2e8f0))';
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#ffffff))';
interface Paint {
  readonly fill?: string;
  readonly stroke?: string;
  readonly width?: number;
}
/** What the screen's CSS paints each plot class with. A mark's own `fill` or `stroke` attribute goes over it. */
const PAINT: Readonly<Record<string, Paint>> = {
  'fs-chart-grid': { stroke: RULE },
  'fs-chart-rule': { stroke: RULE },
  'fs-chart-rule fs-chart-major': { stroke: AXIS },
  'fs-chart-base': { stroke: AXIS },
  'fs-chart-today': { stroke: 'var(--fs-chart-today,var(--fs-time-today,#ea580c))', width: 2 },
  'fs-chart-area': { fill: 'var(--fs-chart-area,var(--fs-muted,#eef2ff))' },
  'fs-chart-band': { stroke: SURFACE },
  'fs-chart-line': { width: 2 },
  'fs-chart-dot': { stroke: SURFACE },
  'fs-chart-cell fs-chart-empty': { fill: SURFACE, stroke: AXIS },
};
/** Font size of the plot's text and of the legend and table. */
const PLOT_PX = 11;
const BOX_PX = 12;
/** Space kept between a tick label and its cell's edges, and the y of the tick rows and area labels, as chart.ts draws them. */
const PAD_PX = 4;
const TICK_Y = 15;
const PERIOD_Y = 33;
const AREA_Y = 14;
/** A legend line, its swatch and the gaps between entries and lines; a table row and its cell padding. */
const LINE_PX = 16;
const SWATCH_PX = 10;
const ROW_PX = 20;
const CELL_PAD = 8;
const GAP_PX = 8;

/** A path number at the screen's precision, which a sum of two of them may not keep: `d` takes no exponent form. */
const at2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * The chart as a scene of what its screen draws now: the legend, then the plot
 * of the range shown (the zoomed part, else the pressed range button's, else the data's) at the plot size of the last
 * draw, with the same marks, sampling and areas, then the data table as a table. Labels wider than their room are left
 * out as on screen, measured in `fonts`. In an `rtl` chart the scene mirrors as the screen does. The range buttons, the
 * zoom slider, the brush and the keyboard cursor are not drawn. Must be called where the chart is, in a browser.
 */
export function chartScene<R>(chart: Chart<R>, options: ChartSceneOptions): Scene {
  const state = STATE.get(chart);
  if (!state) throw new TypeError('chartScene takes a chart made by createChart');
  const [layerOf, areas, today, name, locale, rtl, root, svg, base, gutter] = state();
  const { fonts } = options;
  const color = colors(options.theme ?? 'screen', root);
  const [font] = fonts;
  if (!font) throw new RangeError('chartScene needs at least one font');
  /** The baseline of text of `size` centered on `y`. */
  const central = (y: number, size: number): number => y + (size * (font.ascent + font.descent)) / (2 * font.unitsPerEm);
  /** Each character no font has, once, from text drawn: a label too wide for its room is not. */
  const missing = new Map<number, MissingGlyph>();
  const layout = (s: string, size: number): TextLayout => layoutText(s, fonts, { size, ...(locale !== undefined && { locale }) });
  const lay = (s: string, size: number): TextLine => layout(s, size).lines[0]!;
  const text = (s: string, x: number, y: number, size: number, weight: SceneText['weight'], anchor: SceneText['anchor'], room = Infinity): SceneText | undefined => {
    const laid = layout(s, size);
    const line = laid.lines[0]!;
    if (!line.text || line.width > room) return undefined;
    for (const m of laid.missing) if (!missing.has(m.codePoint)) missing.set(m.codePoint, m);
    return { kind: 'text', x, y, text: line.text, size, weight, fill: color(TEXT), anchor, width: line.width, runs: line.runs };
  };

  const layer = layerOf();
  const width = Number(svg.getAttribute('width'));
  const height = Number(svg.getAttribute('height'));
  const plotted = width > 0 ? layer.plot(width, base) : undefined;
  const points = layer.points();

  // The table's cells, laid out once: their widths set the columns.
  const rows = points.head.length === 0 ? [] : [points.head, ...Array.from({ length: points.length }, (_, i) => points.row(i))];
  const laid = rows.map((r) => r.map((s) => lay(s, BOX_PX)));
  const columns: number[] = [];
  for (const r of laid) r.forEach((l, c) => (columns[c] = Math.max(columns[c] ?? 0, l.width + 2 * CELL_PAD)));
  const tableWidth = columns.reduce((a, w) => a + w, 0);
  // The plot as the screen lays it out: the svg and the count numbers' gutter at its inline start.
  const W = Math.max(width + gutter, tableWidth);
  /** An x laid out left to right, in the scene: mirrored in `rtl`, as a box's start edge or a text's anchor. */
  const mx = (x: number, w = 0): number => (rtl ? W - x - w : x);

  // The legend wraps as the screen's flex row does, at the plot's width.
  const legend: SceneItem[] = [];
  let lx = 0;
  let ly = 0;
  for (const { text: s, fill } of layer.legend) {
    const w = SWATCH_PX + PAD_PX + lay(s, BOX_PX).width;
    if (lx > 0 && lx + w > (width + gutter || W)) [lx, ly] = [0, ly + LINE_PX + PAD_PX];
    const mid = ly + LINE_PX / 2;
    legend.push(
      { kind: 'rect', x: mx(lx, SWATCH_PX), y: mid - SWATCH_PX / 2, width: SWATCH_PX, height: SWATCH_PX, radius: SWATCH_PX / 2, ...(fill === undefined ? { fill: color(SURFACE), stroke: color(AXIS), strokeWidth: 1 } : { fill: color(fill) }) },
      ...[text(s, mx(lx + SWATCH_PX + PAD_PX), central(mid, BOX_PX), BOX_PX, 400, 'start')].filter((t) => t !== undefined),
    );
    lx += w + 3 * PAD_PX;
  }
  const top = layer.legend.length > 0 ? ly + LINE_PX + PAD_PX : 0;
  const dx = rtl ? W - width - gutter : gutter;
  const figure = [...legend, ...(plotted ? plot(plotted) : [])];

  /** The plot's items, as chart.ts `draw` places them, moved to the plot's place in the scene. */
  function plot(p: Plot): SceneItem[] {
    const axis = p.time;
    const drawn = axis ? areas.filter((a) => a.from < axis.to && a.to > axis.from) : [];
    const now = axis && today !== null && axis.from <= today && today < axis.to ? axis.x(today) : null;
    const boxes = drawn.map((a) => {
      const [from, to] = [axis!.x(a.from), axis!.x(a.to)];
      return { label: a.label, l: Math.max(Math.min(from, to), 0), r: Math.min(Math.max(from, to), width) };
    });
    const line = (x: number, y2: number, cls: string): SceneItem => ({ kind: 'line', x1: dx + x, y1: top, x2: dx + x, y2: top + y2, stroke: color(PAINT[cls]!.stroke!), strokeWidth: PAINT[cls]!.width ?? 1 });
    const labels = (ticks: Plot['minor'], y: number, centered: boolean, weight: SceneText['weight']): (SceneText | undefined)[] =>
      ticks.map((t) => {
        const a = Math.max(t.x, 0);
        const b = Math.min(t.x + t.width, width);
        if (b <= a) return undefined;
        return text(t.text, dx + (centered ? (a + b) / 2 : rtl ? b - PAD_PX : a + PAD_PX), top + y, PLOT_PX, weight, centered ? 'middle' : 'start', b - a - 2 * PAD_PX);
      });
    const items: (SceneItem | undefined)[] = [
      ...boxes.map((b): SceneItem => ({ kind: 'rect', x: dx + b.l, y: top, width: b.r - b.l, height: base, fill: color(PAINT['fs-chart-area']!.fill!) })),
      ...(p.frame === false ? [] : [...p.minor.filter((t) => t.x > 0).map((t) => line(t.x, base, 'fs-chart-rule')), ...p.major.filter((t) => t.x > 0).map((t) => line(t.x, height, 'fs-chart-rule fs-chart-major'))]),
      ...p.marks(base).map((e) => mark(e)),
      ...(p.frame === false ? [] : [{ kind: 'line', x1: dx, y1: top + base, x2: dx + width, y2: top + base, stroke: color(AXIS), strokeWidth: 1 } as const]),
      ...(now === null ? [] : [line(now, base, 'fs-chart-today')]),
      ...labels(p.minor, base + TICK_Y, !p.atStart, 400),
      ...labels(p.major, base + PERIOD_Y, false, 600),
      ...(p.labels ?? []).map(({ text: e, room }) => mark(e, room)),
      ...boxes.map((b) => text(b.label, dx + (rtl ? b.r - PAD_PX : b.l + PAD_PX), top + AREA_Y, PLOT_PX, 400, 'start', b.r - b.l - 2 * PAD_PX)),
    ];
    return items.filter((i) => i !== undefined);
  }

  /** A mark the plot made for the screen, as a scene item at the same place: same points, same boxes, same paint. */
  function mark(e: SVGElement, room?: number): SceneItem | undefined {
    const n = (k: string): number => Number(e.getAttribute(k) ?? 0);
    const cls = e.getAttribute('class') ?? '';
    if (e.tagName === 'text') {
      const y = e.getAttribute('dominant-baseline') === 'central' ? central(n('y'), PLOT_PX) : n('y');
      const anchor = (e.getAttribute('text-anchor') ?? 'start') as SceneText['anchor'];
      return text(e.textContent ?? '', dx + n('x'), top + y, PLOT_PX, 400, anchor, room);
    }
    const [fill, stroke] = [e.getAttribute('fill'), e.getAttribute('stroke')];
    const p: Paint = { ...PAINT[cls], ...(fill && { fill }), ...(stroke && { stroke }) };
    const paint = { ...(p.fill && { fill: color(p.fill) }), ...(p.stroke && { stroke: color(p.stroke), strokeWidth: p.width ?? 1 }) };
    switch (e.tagName) {
      case 'line':
        return { kind: 'line', x1: dx + n('x1'), y1: top + n('y1'), x2: dx + n('x2'), y2: top + n('y2'), stroke: color(p.stroke ?? AXIS), strokeWidth: p.width ?? 1 };
      case 'rect':
        return { kind: 'rect', x: dx + n('x'), y: top + n('y'), width: n('width'), height: n('height'), ...(e.hasAttribute('rx') && { radius: n('rx') }), ...paint };
      case 'circle': {
        const r = n('r');
        return { kind: 'rect', x: dx + n('cx') - r, y: top + n('cy') - r, width: 2 * r, height: 2 * r, radius: r, ...paint };
      }
      case 'polyline':
      case 'polygon': {
        const xy = (e.getAttribute('points') ?? '').split(' ').filter(Boolean);
        if (xy.length === 0) return undefined;
        const d = xy.map((pt, i) => {
          const [x, y] = pt.split(',');
          return `${i === 0 ? 'M' : 'L'} ${at2(dx + Number(x))} ${at2(top + Number(y))}`;
        });
        return { kind: 'path', d: `${d.join(' ')}${e.tagName === 'polygon' ? ' Z' : ''}`, ...paint };
      }
    }
    return undefined;
  }

  // The table under the figure, as the screen's data table: a caption, the head, then a row per value.
  const y0 = top + height + GAP_PX;
  const xs = columns.map((_, c) => columns.slice(0, c).reduce((a, w) => a + w, 0));
  const caption = text(name, mx(0), central(y0 + ROW_PX / 2, BOX_PX), BOX_PX, 600, 'start');
  const bottoms: number[] = [];
  const table = laid.map((cells, r): SceneItem => {
    const y = y0 + (r + 1) * ROW_PX;
    bottoms.push(y + ROW_PX);
    // A head cell, or a row's first cell when the row has values: what the screen writes as `th`.
    const header = (c: number): boolean => r === 0 || (c === 0 && cells.length > 1);
    return {
      kind: 'group',
      role: 'row',
      items: [
        ...cells.map((l, c): SceneItem => {
          const start = c === 0;
          const t = text(l.text, mx(start ? xs[c]! + CELL_PAD : xs[c]! + columns[c]! - CELL_PAD), central(y + ROW_PX / 2, BOX_PX), BOX_PX, header(c) ? 700 : 400, start ? 'start' : 'end');
          return { kind: 'group', role: header(c) ? 'header' : 'cell', items: t ? [t] : [] };
        }),
        { kind: 'group', role: 'artifact', items: [{ kind: 'line', x1: mx(0, tableWidth), y1: y + ROW_PX, x2: mx(0, tableWidth) + tableWidth, y2: y + ROW_PX, stroke: color(RULE), strokeWidth: 1 }] },
      ],
    };
  });
  const figureBottom = top + height;
  return {
    width: W,
    height: bottoms.at(-1) ?? figureBottom,
    direction: rtl ? 'rtl' : 'ltr',
    lang: locale ?? new Intl.DateTimeFormat().resolvedOptions().locale,
    title: options.title ?? name,
    fonts,
    items: [
      { kind: 'group', role: 'figure', name: svg.getAttribute('aria-label') ?? layer.summary, items: figure },
      ...(table.length > 0 ? [{ kind: 'group', role: 'paragraph', items: caption ? [caption] : [] } as const, { kind: 'group', role: 'table', name, items: table } as const] : []),
    ],
    bands: { rows: [figureBottom, ...(table.length > 0 ? [y0 + ROW_PX, ...bottoms] : [])], columns: [...new Set([...(plotted?.minor ?? []).map((t) => dx + t.x), ...xs.map((x) => mx(x))])].filter((x) => x > 0 && x < W).sort((a, b) => a - b) },
    repeat: { top: 0, start: 0 },
    missing: [...missing.values()],
  };
}

/**
 * A sparkline of `points` as scene items in `box`, as `sparkline` draws it: the same points `sparkCoords` keeps and a
 * dot on the last one, under `area` filled down to the lowest value, or the bars `sparkBars` gives for `shape` `bar`.
 * The figure is named by `messages.trend`, or `messages.noValue` without points. For a cell of a table scene, such as a
 * Grid scene's cell template. Throws RangeError for points `sparkCoords` refuses.
 */
export function sparklineScene(points: readonly SparkPoint[], box: SparklineBox, options: SparklineSceneOptions = {}): SceneItem[] {
  const msgs = { ...DEFAULT_MESSAGES, ...options.messages };
  const rtl = options.direction === 'rtl';
  const xy = sparkCoords(points, box.width, box.height, rtl);
  if (xy.length === 0) return [{ kind: 'group', role: 'figure', name: msgs.noValue, items: [] }];
  const fill = colors(options.theme ?? 'default')('var(--fs-chart-series-1,var(--fs-chart-1,#257de0))');
  const n = new Intl.NumberFormat(options.locale);
  const vs = points.map((p) => p.value);
  const [lo, hi] = vs.reduce(([l, h], v) => [Math.min(l, v), Math.max(h, v)], [Infinity, -Infinity]);
  const [cx, cy] = xy.at(-1)!;
  // The dot's radius and the area's floor are the sparkline's padding, as on screen.
  const r = 2;
  const path = (pts: readonly (readonly [number, number])[]): string => pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${at2(box.x + x)} ${at2(box.y + y)}`).join(' ');
  const items: SceneItem[] =
    options.shape === 'bar'
      ? sparkBars(points, box.width, box.height, rtl).map(([x, y, width, height]) => ({ kind: 'rect', x: at2(box.x + x), y: at2(box.y + y), width, height, fill }))
      : [
          ...(options.area ? [{ kind: 'path', d: `${path([...xy, [cx, box.height - r], [xy[0]![0], box.height - r]])} Z`, fill, opacity: 0.2 } as const] : []),
          { kind: 'path', d: path(xy), stroke: fill, strokeWidth: 1.5 },
          { kind: 'rect', x: box.x + cx - r, y: box.y + cy - r, width: 2 * r, height: 2 * r, radius: r, fill },
        ];
  return [{ kind: 'group', role: 'figure', name: msgs.trend(points.length, n.format(vs[0]!), n.format(vs.at(-1)!), n.format(lo), n.format(hi)), items }];
}
