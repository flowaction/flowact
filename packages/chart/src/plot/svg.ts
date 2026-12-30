import { at2, type Mark, type PathData, type PlotPaint } from './draw.ts';

const SVG = 'http://www.w3.org/2000/svg';
const TEXT = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';
/** A text halo: a surface-colored stroke under the fill, the color of the plot's background. */
const HALO = { stroke: 'var(--fs-chart-surface,var(--fs-bg,#ffffff))', 'stroke-width': 3, 'stroke-linejoin': 'round', 'paint-order': 'stroke' };

/** `d` as svg path text, numbers to 0.01 px. */
export const pathText = (d: PathData): string => d.map((v) => (typeof v === 'number' ? at2(v) : v)).join(' ');

/**
 * The svg elements of a draw list. Paint goes in presentation attributes, which a strict content security policy
 * allows and CSS variables resolve in; a shape without `fill` is not filled. A draw list's text anchors are left and
 * right, as svg's are under the plot's `direction: ltr`.
 */
export function svgMarks(doc: Document, marks: readonly Mark[]): SVGElement[] {
  const set = (e: SVGElement, attrs: Readonly<Record<string, string | number | undefined>>): SVGElement => {
    // `for in` over a literal, with no spread or entries array: a third less time for 10,000 marks.
    for (const k in attrs) {
      const v = attrs[k];
      if (v !== undefined) e.setAttribute(k, typeof v === 'number' ? String(at2(v)) : v);
    }
    return e;
  };
  const el = (name: string, attrs: Readonly<Record<string, string | number | undefined>>, children: readonly (SVGElement | string)[] = []): SVGElement => {
    const e = set(doc.createElementNS(SVG, name) as SVGElement, attrs);
    if (children.length) e.append(...children);
    return e;
  };
  const paint = (e: SVGElement, m: PlotPaint): SVGElement =>
    set(e, { fill: m.fill ?? 'none', stroke: m.stroke, 'stroke-width': m.strokeWidth, 'stroke-dasharray': m.dash?.join(' '), opacity: m.opacity });
  const one = (m: Mark): SVGElement => {
    switch (m.kind) {
      case 'rect':
        return paint(el('rect', { x: m.x, y: m.y, width: m.width, height: m.height, rx: m.radius }), m);
      case 'line':
        return paint(el('line', { x1: m.x1, y1: m.y1, x2: m.x2, y2: m.y2 }), m);
      case 'path':
        return paint(el('path', { d: pathText(m.d) }), m);
      case 'circle':
        return paint(el('circle', { cx: m.cx, cy: m.cy, r: m.r }), m);
      case 'text':
        return el(
          'text',
          { x: m.x, y: m.y, 'text-anchor': m.anchor, 'dominant-baseline': m.baseline === 'central' ? 'central' : undefined, 'font-size': m.size, 'font-weight': m.weight, fill: m.fill ?? TEXT, ...(m.halo && HALO) },
          [m.text],
        );
      case 'clip':
        // A nested svg cuts its content to its box; the view box keeps the content's coordinates.
        return el('svg', { x: m.x, y: m.y, width: m.width, height: m.height, viewBox: [m.x, m.y, m.width, m.height].map(at2).join(' ') }, m.items.map(one));
      case 'dots': {
        const { xs, ys, size } = m;
        if (m.shape === 'square') {
          // Filled squares, not square caps: a zero-length segment's cap has no direction, and WebKit paints it wider (measured).
          const d = Array.from(xs, (x, i) => {
            const s = typeof size === 'number' ? size : size[i]!;
            return `M${at2(x - s / 2)} ${at2(ys[i]! - s / 2)}h${at2(s)}v${at2(s)}h${at2(-s)}z`;
          }).join('');
          return el('path', { d, fill: m.fill, opacity: m.opacity });
        }
        if (typeof size !== 'number') return el('g', { fill: m.fill, opacity: m.opacity }, Array.from(xs, (x, i) => el('circle', { cx: x, cy: ys[i], r: size[i]! / 2 })));
        // Each point is a zero-length segment whose round cap is the dot.
        const d = Array.from(xs, (x, i) => `M${at2(x)} ${at2(ys[i]!)}h0`).join('');
        return el('path', { d, fill: 'none', stroke: m.fill, 'stroke-width': size, 'stroke-linecap': 'round', opacity: m.opacity });
      }
    }
  };
  return marks.map(one);
}
