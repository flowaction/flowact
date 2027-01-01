/**
 * Shapes kinds share, as `PathData`: arcs, annular sectors plain and rounded, rounded rectangles, and markers. Only `M`,
 * `L`, `C`, and `Z`, the output scene's path grammar, so the svg, a canvas, and a scene draw the same outline. An arc is one cubic
 * `C` per quarter turn or less, within 0.03% of the circle's radius.
 */
import type { Box, PathData } from './draw.ts';

/** The point at `angle` degrees, 0 at 12 o'clock, clockwise, `r` px from (cx, cy). */
export function polar(cx: number, cy: number, r: number, angle: number): [number, number] {
  const a = (angle * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
}

/** The `C` segments of an arc from angle `a0` to `a1` (either way round) at radius `r`, starting where the path is. */
function arcTo(cx: number, cy: number, r: number, a0: number, a1: number): (number | 'C')[] {
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90 - 1e-9));
  const step = (a1 - a0) / n;
  // Each control point sits on the tangent, 4/3 tan(step / 4) radii from its end.
  const k = (4 / 3) * Math.tan((step * Math.PI) / 720);
  const out: (number | 'C')[] = [];
  for (let i = 0; i < n; i++) {
    const [s, e] = [a0 + i * step, a0 + (i + 1) * step].map((a) => (a * Math.PI) / 180) as [number, number];
    const [x0, y0] = [cx + r * Math.sin(s), cy - r * Math.cos(s)];
    const [x1, y1] = [cx + r * Math.sin(e), cy - r * Math.cos(e)];
    out.push('C', x0 + k * r * Math.cos(s), y0 + k * r * Math.sin(s), x1 - k * r * Math.cos(e), y1 - k * r * Math.sin(e), x1, y1);
  }
  return out;
}

/** An open arc at radius `r` from angle `a0` to `a1`, for a gauge track or a polar grid circle. */
export const arc = (cx: number, cy: number, r: number, a0: number, a1: number): PathData => ['M', ...polar(cx, cy, r, a0), ...arcTo(cx, cy, r, a0, a1)];

/** A pie slice, or a donut's when `inner` > 0: the outer arc from `a0` to `a1`, the inner arc back, closed. */
export function sector(cx: number, cy: number, inner: number, outer: number, a0: number, a1: number): PathData {
  const back: PathData = inner > 0 ? ['L', ...polar(cx, cy, inner, a1), ...arcTo(cx, cy, inner, a1, a0)] : ['L', cx, cy];
  return ['M', ...polar(cx, cy, outer, a0), ...arcTo(cx, cy, outer, a0, a1), ...back, 'Z'];
}

const RAD = Math.PI / 180;
type Point = readonly [number, number];

/** The `C` segments of the circle around `c` of radius `r` from `p0` to `p1` on it, the short way round. */
function bend(c: Point, r: number, p0: Point, p1: Point): (number | 'C')[] {
  const angle = (p: Point): number => Math.atan2(p[0] - c[0], c[1] - p[1]) / RAD;
  const a0 = angle(p0);
  const turn = ((((angle(p1) - a0) % 360) + 540) % 360) - 180;
  return arcTo(c[0], c[1], r, a0, a0 + turn);
}

/**
 * The sector between radii `inner` and `outer` from angle `a0` to `a1` (degrees, 0 at 12 o'clock, clockwise; either
 * order), around (cx, cy). `padAngle` (degrees) moves each edge inward along its radius by `sqrt(inner² + outer²) *
 * sin(padAngle / 2)` px, so neighbours keep a gap of even width. Where the edges of a slice under a half turn meet
 * before the inner radius they end in a point; past a half turn an edge ends where it passes the center, and the inner
 * arc runs between those places. `cornerRadius` (px) rounds the four corners, each with a circle touching the edge and the arc, shrunk
 * until it fits. Empty for a sector the padding swallows.
 */
export function roundedSector(cx: number, cy: number, inner: number, outer: number, a0: number, a1: number, cornerRadius = 0, padAngle = 0): PathData {
  const [from, to] = a0 <= a1 ? [a0, a1] : [a1, a0];
  const span = to - from;
  if (span <= 0 || outer <= inner) return [];
  // A lone slice's angle sums to a hair under 360 in floating point.
  if (span >= 360 - 1e-9) return [...arc(cx, cy, outer, from, from + 360), 'Z', ...(inner > 0 ? [...arc(cx, cy, inner, from + 360, from), 'Z' as const] : [])];
  const h = (span / 2) * RAD;
  const sin = Math.sin(h);
  const d = padAngle > 0 ? Math.hypot(inner, outer) * Math.sin((padAngle / 2) * RAD) : 0;
  const acute = span < 180;
  // Under a half turn the edges, each `d` px inside its radius, meet at `apex` px out on the middle radius.
  const apex = acute ? d / sin : 0;
  if (apex >= outer || d >= outer) return [];
  const ring = inner > (acute ? apex : d);
  const base = ring || !acute ? inner : apex;
  const room = Math.max(0, Math.min(cornerRadius, (outer - base) / 2));
  // A corner circle fits while its center stays on its side of the middle radius.
  const rOut = Math.max(0, acute ? Math.min(room, (outer * sin - d) / (1 + sin)) : Math.min(room, (outer - d) / 2));
  const rIn = ring ? Math.max(0, acute ? Math.min(room, (inner * sin - d) / (1 - sin)) : room) : 0;

  const at = (s: number, t: number, theta: number): Point => {
    const a = theta * RAD;
    return [cx + s * Math.sin(a) + t * Math.cos(a), cy - s * Math.cos(a) + t * Math.sin(a)];
  };
  /** A corner on the edge at `theta` (`side` 1 for the start edge, -1 for the end) against the circle of radius `r`. */
  const corner = (r: number, rc: number, theta: number, side: 1 | -1, outside: boolean) => {
    const reach = outside ? r - rc : r + rc;
    const s = Math.sqrt(Math.max(0, reach * reach - (d + rc) ** 2));
    const center = at(s, side * (d + rc), theta);
    const k = r / reach;
    return { center, edge: at(s, side * d, theta), arc: [cx + (center[0] - cx) * k, cy + (center[1] - cy) * k] as Point, angle: Math.atan2(d + rc, s) / RAD };
  };
  const os = corner(outer, rOut, from, 1, true);
  const oe = corner(outer, rOut, to, -1, true);
  const out: (number | 'M' | 'L' | 'C' | 'Z')[] = ['M', ...os.arc, ...arc(cx, cy, outer, from + os.angle, to - oe.angle).slice(3)];
  if (rOut > 0) out.push(...bend(oe.center, rOut, oe.arc, oe.edge));
  if (ring) {
    const ie = corner(inner, rIn, to, -1, false);
    const is = corner(inner, rIn, from, 1, false);
    out.push('L', ...ie.edge);
    if (rIn > 0) out.push(...bend(ie.center, rIn, ie.edge, ie.arc));
    out.push(...arc(cx, cy, inner, to - ie.angle, from + is.angle).slice(3));
    if (rIn > 0) out.push(...bend(is.center, rIn, is.arc, is.edge));
  } else if (acute) out.push('L', ...polar(cx, cy, apex, from + span / 2));
  else {
    // Each edge runs to its foot, `d` px from the center square to its radius, then across toward the center.
    out.push('L', ...polar(cx, cy, d, to - 90));
    if (inner > 0) out.push('L', ...polar(cx, cy, inner, to - 90), ...arc(cx, cy, inner, to - 90, from + 90).slice(3));
    else out.push('L', cx, cy);
    out.push('L', ...polar(cx, cy, d, from + 90));
  }
  out.push('L', ...os.edge);
  if (rOut > 0) out.push(...bend(os.center, rOut, os.edge, os.arc));
  out.push('Z');
  return out;
}

/** The box around a sector before padding and rounding: its corners and the outer arc's leftmost, top, rightmost, and bottom points. */
export function sectorBox(cx: number, cy: number, inner: number, outer: number, a0: number, a1: number): Box {
  const [from, to] = a0 <= a1 ? [a0, a1] : [a1, a0];
  const points = [polar(cx, cy, inner, from), polar(cx, cy, inner, to), polar(cx, cy, outer, from), polar(cx, cy, outer, to)];
  for (let a = Math.ceil(from / 90) * 90; a < to; a += 90) points.push(polar(cx, cy, outer, a));
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/**
 * A rectangle with corner radius `r`, at most half its shorter side, on the corners `corners` names in the order top
 * left, top right, bottom right, bottom left: a bar rounds only its value end.
 */
export function roundedRect(x: number, y: number, width: number, height: number, r: number, corners: readonly [boolean, boolean, boolean, boolean] = [true, true, true, true]): PathData {
  const [tl, tr, br, bl] = corners.map((c) => (c ? Math.max(0, Math.min(r, width / 2, height / 2)) : 0)) as [number, number, number, number];
  // A quarter circle is one `C` whose controls sit 0.5523 radii from each end, toward the corner.
  const q = 1 - 0.5523;
  return [
    'M', x + tl, y,
    'L', x + width - tr, y,
    'C', x + width - tr * q, y, x + width, y + tr * q, x + width, y + tr,
    'L', x + width, y + height - br,
    'C', x + width, y + height - br * q, x + width - br * q, y + height, x + width - br, y + height,
    'L', x + bl, y + height,
    'C', x + bl * q, y + height, x, y + height - bl * q, x, y + height - bl,
    'L', x, y + tl,
    'C', x, y + tl * q, x + tl * q, y, x + tl, y,
    'Z',
  ];
}

export type MarkerShape = 'circle' | 'square' | 'diamond' | 'triangle' | 'cross' | 'star';

/** A marker of `size` px across, centered on (cx, cy). */
export function marker(shape: MarkerShape, cx: number, cy: number, size: number): PathData {
  const h = size / 2;
  const poly = (points: readonly (readonly [number, number])[]): PathData => [...points.flatMap(([x, y], i) => [i === 0 ? 'M' : 'L', cx + x * h, cy + y * h] as const), 'Z'];
  switch (shape) {
    case 'circle':
      return [...arc(cx, cy, h, 0, 360), 'Z'];
    case 'square':
      return poly([[-1, -1], [1, -1], [1, 1], [-1, 1]]);
    case 'diamond':
      return poly([[0, -1], [1, 0], [0, 1], [-1, 0]]);
    case 'triangle':
      return poly([[0, -1], [1, 1], [-1, 1]]);
    case 'cross': {
      const t = 1 / 3;
      return poly([[-t, -1], [t, -1], [t, -t], [1, -t], [1, t], [t, t], [t, 1], [-t, 1], [-t, t], [-1, t], [-1, -t], [-t, -t]]);
    }
    case 'star':
      return poly(Array.from({ length: 10 }, (_, i) => polar(0, 0, i % 2 === 0 ? 1 : 0.4, i * 36)));
  }
}
