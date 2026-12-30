/**
 * What a pointer is on in a drawn plot beyond the point `pointFinder` finds: the category of the band or
 * point axis the shown series share, and each series' point there. The tooltip reads these.
 */
import type { AxisInfo, AxisScale, Dir } from './draw.ts';
import type { Drawn } from './layout.ts';
import type { At } from './points.ts';

/** px of the svg `svg` under a pointer at `clientX`, `clientY`. */
export function svgPoint(svg: Element, e: { readonly clientX: number; readonly clientY: number }): [x: number, y: number] {
  const r = svg.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}

/** A band or point axis every shown series has its points on, in direction `dir`. */
export interface SharedAxis {
  readonly dir: Dir;
  readonly info: AxisInfo;
  readonly scale: AxisScale;
}

/**
 * The band or point axis every shown series gives categories on, when they share one and none has tables of its own:
 * the axis of one wide table (`tablesOf`). Undefined otherwise.
 */
export function sharedAxis(d: Drawn): SharedAxis | undefined {
  const first = d.shown[0];
  const info = first?.axis;
  if (!info || !d.shown.every((s) => s.axis?.id === info.id && s.points.category && !s.tables)) return undefined;
  for (const dir of ['x', 'y', 'rotation', 'radius'] as const) {
    if (first.entry[dir] !== info.id) continue;
    const scale = d.frame[dir](info.id);
    if (scale.type === 'band' || scale.type === 'point') return { dir, info, scale };
  }
  return undefined;
}

/**
 * The category index of `axis` under a pointer at svg px (x, y) of `d`, or null. A cartesian axis inverts the
 * pointer's x or y inside the plot area. A rotation axis takes the category nearest the pointer's angle. A radius axis
 * draws its categories as rings, so it takes the category of the point `find` (the plot's `pointFinder`) finds.
 */
export function categoryAt(d: Drawn, axis: SharedAxis, x: number, y: number, find: (x: number, y: number) => At | null): number | null {
  const { dir, info, scale } = axis;
  const of = (at: At | null | undefined): number | null => (at ? (d.shown[at.series]!.points.category?.(at.index) ?? null) : null);
  const coords = d.shown[0]?.entry.kind.coords;
  if (dir === 'rotation' && typeof coords === 'object') return of(coords.hit(d, x, y));
  if (dir === 'radius') return of(find(x, y));
  const { area } = d.frame;
  const ltr = d.layout.rtl ? d.width - x : x;
  if (ltr < area.x || ltr > area.x + area.width || y < area.y || y > area.y + area.height) return null;
  if (scale.type !== 'band' && scale.type !== 'point') return null;
  const c = scale.invert(dir === 'x' ? ltr : y);
  return c === undefined ? null : info.categories.indexOf(c);
}

const byCategory = new WeakMap<Drawn, Map<number, number>[]>();

/** For each shown series of `d` in order, the index of its point at category `c`, or null where it has none. */
export function pointsAt(d: Drawn, c: number): (number | null)[] {
  let maps = byCategory.get(d);
  if (!maps) byCategory.set(d, (maps = d.shown.map(({ points }) => new Map(Array.from({ length: points.category ? points.length : 0 }, (_, i) => [points.category!(i), i])))));
  return maps.map((m) => m.get(c) ?? null);
}
