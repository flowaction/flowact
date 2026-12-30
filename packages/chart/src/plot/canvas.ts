/**
 * The canvas 2D renderer of a plot's series layer. Once the layer crosses a limit, its marks go on one
 * canvas between an svg of the layers below it (grid) and the plot's svg of the layers above (axes, labels, overlay,
 * cursor); text stays in the svg. The keyboard, the table, and the image's name read the series' data points, so they
 * do not change. Only `plotCanvas` reaches this module, so a plot without it carries none of it.
 */
import { adoptStyle } from '../adopt-style.ts';
import { colors } from '../parts/color.ts';
import type { Dots, Mark, PlotMark, PlotPaint } from './draw.ts';
import { walkPath } from './hit.ts';
import { svgMarks } from './svg.ts';

/** When a plot's series layer goes to the canvas: when any count passes its limit. */
export interface CanvasLimits {
  /** Points a series draws in bulk, summed over the plot. A scatter draws its points in bulk past 10,000. Default 100,000. */
  readonly points?: number;
  /** Bulk points sized one by one, such as bubbles, summed over the plot. Default 10,000. */
  readonly sizedPoints?: number;
  /** Rectangles drawn one per data point, such as bars, heatmap cells, and treemap tiles. Default 10,000. */
  readonly rects?: number;
}

/** Past these counts the svg leaves the first-render budget or memory runs high. */
export const CANVAS_LIMITS: Required<CanvasLimits> = { points: 100_000, sizedPoints: 10_000, rects: 10_000 };

/** True when the series layer `marks` passes a limit: rects with an `item` and bulk points count, other marks do not. */
export function overLimits(marks: readonly Mark[], limits: Required<CanvasLimits>): boolean {
  let [points, sized, rects] = [0, 0, 0];
  const count = (m: Mark): void => {
    if (m.kind === 'dots') {
      points += m.xs.length;
      if (typeof m.size !== 'number') sized += m.xs.length;
    } else if (m.kind === 'rect' && m.item) rects++;
    else if (m.kind === 'clip') m.items.forEach((i) => count(i as Mark));
  };
  marks.forEach(count);
  return points > limits.points || sized > limits.sizedPoints || rects > limits.rects;
}

declare const RENDERER: unique symbol;
/** A renderer for a plot's series layer, made by `plotCanvas`. Pass it as the plot's `renderer`; it has no members to read. */
export interface PlotRenderer {
  readonly [RENDERER]: true;
}

/** What the plot holds of its renderer, once mounted next to its svg. */
export interface SeriesLayer {
  /** Takes `marks[from, to)` onto the canvas when they pass the limits, and returns the marks left to the plot's svg. */
  draw(marks: readonly Mark[], layer: readonly [from: number, to: number], width: number, height: number): readonly Mark[];
  /** Stops listening to display changes. */
  destroy(): void;
}

/** What a `PlotRenderer` is inside the package. */
export interface Renderer {
  mount(svg: SVGSVGElement): SeriesLayer;
}

/**
 * Lets a plot draw its series layer on one canvas 2D once a count passes `limits` (default `CANVAS_LIMITS`);
 * below them the plot stays svg. Throws RangeError for a limit that is not a number 0 or more.
 */
export function plotCanvas(limits: CanvasLimits = {}): PlotRenderer {
  const all = { ...CANVAS_LIMITS, ...limits };
  for (const [k, v] of Object.entries(all)) if (!(v >= 0)) throw new RangeError(`canvas limit ${k} must be 0 or more, not ${v}`);
  const renderer: Renderer = { mount: (svg) => canvasLayer(svg, all) };
  return renderer as unknown as PlotRenderer;
}

const STYLE = '.fs-plot-under,.fs-plot-canvas{position:absolute;left:0;top:0;pointer-events:none}';
const SVG = 'http://www.w3.org/2000/svg';
/** Subpaths per fill: Chrome and WebKit fill nothing, with no error, for one path of 1,000,000 arcs. */
const CUT = 10_000;

function canvasLayer(svg: SVGSVGElement, limits: Required<CanvasLimits>): SeriesLayer {
  const doc = svg.ownerDocument;
  const win = doc.defaultView!;
  adoptStyle(svg, STYLE);
  const under = doc.createElementNS(SVG, 'svg');
  under.setAttribute('class', 'fs-plot-under');
  under.setAttribute('aria-hidden', 'true');
  const canvas = doc.createElement('canvas');
  canvas.className = 'fs-plot-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const scratch = doc.createElement('canvas');
  let shown: { marks: readonly Mark[]; width: number; height: number } | null = null;

  const paint = (): void => {
    const ctx = canvas.getContext('2d');
    if (!shown || !ctx) return;
    const { marks, width, height } = shown;
    const dpr = win.devicePixelRatio || 1;
    // Setting a size clears the canvas, also to the same size.
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    if (width === 0 || height === 0) return;
    const [sx, sy] = [canvas.width / width, canvas.height / height];
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    // Variables resolve on the canvas, as on the svg's marks; once per color text a paint.
    const css = colors('screen', canvas);
    const known = new Map<string, string>();
    const color = (v: string): string => {
      let c = known.get(v);
      if (c === undefined) known.set(v, (c = css(v).trim()));
      return c;
    };
    drawMarks(ctx, marks, color, scratch);
  };

  // Colors come from CSS variables at paint time, so a change of theme, forced colors, or pixel ratio paints again.
  const themes = ['(prefers-color-scheme: dark)', '(forced-colors: active)'].map((q) => win.matchMedia(q));
  let ratio: MediaQueryList | undefined;
  const repaint = (): void => {
    ratio?.removeEventListener('change', repaint);
    ratio = win.matchMedia(`(resolution: ${win.devicePixelRatio || 1}dppx)`);
    ratio.addEventListener('change', repaint);
    paint();
  };
  for (const q of themes) q.addEventListener('change', paint);

  return {
    draw(marks, [from, to], width, height) {
      const layer = marks.slice(from, to);
      if (!overLimits(layer, limits)) {
        shown = null;
        under.remove();
        canvas.remove();
        return marks;
      }
      under.setAttribute('width', String(width));
      under.setAttribute('height', String(height));
      under.replaceChildren(...svgMarks(doc, marks.slice(0, from)));
      if (canvas.nextSibling !== svg) svg.before(under, canvas);
      shown = { marks: layer.filter((m) => m.kind !== 'text'), width, height };
      if (ratio) paint();
      else repaint();
      return [...layer.filter((m) => m.kind === 'text'), ...marks.slice(to)];
    },
    destroy() {
      for (const q of themes) q.removeEventListener('change', paint);
      ratio?.removeEventListener('change', repaint);
    },
  };
}

/** A shape mark's outline, cut into paths of at most `CUT` subpaths each. */
function outline(m: Exclude<PlotMark, { kind: 'text' | 'clip' }>): Path2D[] {
  const p = new Path2D();
  switch (m.kind) {
    case 'rect':
      if (m.radius) p.roundRect(m.x, m.y, m.width, m.height, m.radius);
      else p.rect(m.x, m.y, m.width, m.height);
      return [p];
    case 'line':
      p.moveTo(m.x1, m.y1);
      p.lineTo(m.x2, m.y2);
      return [p];
    case 'circle':
      p.arc(m.cx, m.cy, m.r, 0, 2 * Math.PI);
      return [p];
    case 'path': {
      const paths = [p];
      let subpaths = 0;
      walkPath(m.d, {
        move(x, y) {
          if (++subpaths > CUT) {
            paths.push(new Path2D());
            subpaths = 1;
          }
          paths.at(-1)!.moveTo(x, y);
        },
        line: (x, y) => paths.at(-1)!.lineTo(x, y),
        curve: (x1, y1, x2, y2, x, y) => paths.at(-1)!.bezierCurveTo(x1, y1, x2, y2, x, y),
        close: () => paths.at(-1)!.closePath(),
      });
      return paths;
    }
  }
}

/** Draws `marks` in order. A shape without `fill` is not filled, as in the svg; text is skipped. */
function drawMarks(ctx: CanvasRenderingContext2D, marks: readonly Mark[], color: (v: string) => string, scratch: HTMLCanvasElement): void {
  /** Fills, then strokes, `paths` on `c` at full opacity. */
  const paint = (c: CanvasRenderingContext2D, m: PlotPaint, paths: readonly Path2D[]): void => {
    if (m.fill && m.fill !== 'none') {
      c.fillStyle = color(m.fill);
      for (const p of paths) c.fill(p);
    }
    if (m.stroke && m.stroke !== 'none') {
      c.strokeStyle = color(m.stroke);
      c.lineWidth = m.strokeWidth ?? 1;
      c.setLineDash(m.dash ?? []);
      for (const p of paths) c.stroke(p);
    }
  };
  for (const m of marks) {
    if (m.kind === 'text') continue;
    if (m.kind === 'dots') {
      drawDots(ctx, m, color(m.fill), scratch);
      continue;
    }
    if (m.kind === 'clip') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(m.x, m.y, m.width, m.height);
      ctx.clip();
      drawMarks(ctx, m.items as readonly Mark[], color, scratch);
      ctx.restore();
      continue;
    }
    const alpha = m.opacity ?? 1;
    const paths = outline(m);
    if (alpha < 1 && m.fill && m.fill !== 'none' && m.stroke && m.stroke !== 'none') {
      // As svg's opacity, over the filled and stroked shape as one: a stroke does not show the fill under it.
      layer(ctx, scratch, alpha, (c) => paint(c, m, paths));
    } else {
      ctx.globalAlpha = alpha;
      paint(ctx, m, paths);
      ctx.globalAlpha = 1;
    }
  }
}

/** Draws `draw` on a clear canvas the size of `ctx`'s, with its transform, then that canvas over `ctx` at `alpha`. */
function layer(ctx: CanvasRenderingContext2D, scratch: HTMLCanvasElement, alpha: number, draw: (c: CanvasRenderingContext2D) => void): void {
  scratch.width = ctx.canvas.width;
  scratch.height = ctx.canvas.height;
  const c = scratch.getContext('2d')!;
  c.setTransform(ctx.getTransform());
  draw(c);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.drawImage(scratch, 0, 0);
  ctx.restore();
}

/** The device px a dot covers, from the px holding its center, and its alpha in each, from 4 x 4 samples a px. */
interface Coverage {
  readonly dx: Int32Array;
  readonly dy: Int32Array;
  readonly alpha: Uint8Array;
}

/** Quarter device px: where a dot's center may sit inside a px, so a dot lands within 1/8 px of its place. */
const PHASES = 4;

/**
 * The coverage of a dot `diameter` device px wide whose center is `fx`, `fy` quarters of a px into its px, at the
 * fill's alpha `a` (0 to 255).
 */
function coverage(shape: Dots['shape'], diameter: number, fx: number, fy: number, a: number): Coverage {
  const reach = Math.ceil(diameter / 2) + 1;
  const half = diameter / 2;
  const [cx, cy] = [(fx + 0.5) / PHASES, (fy + 0.5) / PHASES];
  const [dx, dy, alpha]: [number[], number[], number[]] = [[], [], []];
  const inside = (u: number, v: number): boolean => (shape === 'circle' ? u * u + v * v <= half * half : Math.abs(u) <= half && Math.abs(v) <= half);
  for (let y = -reach; y <= reach; y++)
    for (let x = -reach; x <= reach; x++) {
      // The px's nearest and farthest points from the center: wholly out or wholly in needs no samples.
      const [nu, nv] = [Math.max(x - cx, 0, cx - x - 1), Math.max(y - cy, 0, cy - y - 1)];
      if (!inside(nu, nv)) continue;
      const [fu, fv] = [Math.max(Math.abs(x - cx), Math.abs(x + 1 - cx)), Math.max(Math.abs(y - cy), Math.abs(y + 1 - cy))];
      let hits = inside(fu, fv) ? 16 : 0;
      if (!hits) for (let k = 0; k < 16; k++) if (inside(x + ((k & 3) + 0.5) / 4 - cx, y + ((k >> 2) + 0.5) / 4 - cy)) hits++;
      if (hits) {
        dx.push(x);
        dy.push(y);
        alpha.push(Math.round((hits / 16) * a));
      }
    }
  return { dx: Int32Array.from(dx), dy: Int32Array.from(dy), alpha: Uint8Array.from(alpha) };
}

/**
 * Bulk points in one pass over the pixels (no `arc`, whose 1,000,000 points take Firefox 1.4 s). Each
 * point writes its shape's coverage at its device px, keeping the higher alpha where points overlap, as one svg path
 * paints the union of its dots; the pixels then go over the canvas once, at the mark's opacity.
 */
function drawDots(ctx: CanvasRenderingContext2D, m: Dots, fill: string, scratch: HTMLCanvasElement): void {
  const { width: w, height: h } = ctx.canvas;
  const { a: sx, d: sy } = ctx.getTransform();
  const probe = ctx.canvas.ownerDocument.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  probe.fillStyle = fill;
  probe.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0, a = 0] = probe.getImageData(0, 0, 1, 1).data;
  const image = ctx.createImageData(w, h);
  const px = image.data;
  // Tables by diameter in quarter device px and by where the center sits in its px.
  const tables = new Map<number, Coverage>();
  const { xs, ys, size } = m;
  for (let i = 0; i < xs.length; i++) {
    const quarters = Math.round((typeof size === 'number' ? size : size[i]!) * sx * PHASES);
    const ux = Math.floor(xs[i]! * sx * PHASES);
    const uy = Math.floor(ys[i]! * sy * PHASES);
    const fx = ux & (PHASES - 1);
    const fy = uy & (PHASES - 1);
    const key = (quarters * PHASES + fx) * PHASES + fy;
    let c = tables.get(key);
    if (!c) tables.set(key, (c = coverage(m.shape, quarters / PHASES, fx, fy, a)));
    const { dx, dy, alpha } = c;
    const x0 = (ux - fx) / PHASES;
    const y0 = (uy - fy) / PHASES;
    for (let k = 0; k < alpha.length; k++) {
      const x = x0 + dx[k]!;
      const y = y0 + dy[k]!;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const p = (y * w + x) * 4;
      const cover = alpha[k]!;
      if (cover <= px[p + 3]!) continue;
      px[p] = r;
      px[p + 1] = g;
      px[p + 2] = b;
      px[p + 3] = cover;
    }
  }
  layer(ctx, scratch, m.opacity ?? 1, (c) => c.putImageData(image, 0, 0));
}
