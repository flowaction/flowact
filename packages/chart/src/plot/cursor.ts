/**
 * One cursor over several plots: a dashed line, and the tooltip of each plot that has one, at the category, time, or
 * number the reader is on in any of them. `plotCursor` makes the object the plots share; a plot without it carries none
 * of this. A linked plot says nothing to a screen reader: only the one with the focus does.
 */
import type { WallTime } from '@flowact/time';
import { mirror, numeric, type Category, type SeriesPoints } from './draw.ts';
import type { AxisModel } from './axes.ts';
import type { Drawn, Prepared } from './layout.ts';
import { pointsAt, svgPoint } from './pointer.ts';
import { itemOf, type At, type PlotItem } from './points.ts';
import { svgMarks } from './svg.ts';

declare const CURSOR: unique symbol;
/** A cursor `plotCursor` makes. Pass the same one in the `cursor` of every plot it links; it has no members to read. */
export interface PlotCursor {
  readonly [CURSOR]: true;
}

/** What `createPlot` gives the cursor. */
export interface CursorHost {
  /** The svg's positioned parent, which the tooltip is in too. */
  readonly box: HTMLElement;
  readonly svg: SVGSVGElement;
  readonly rtl: boolean;
  /** The last draw, or undefined while loading, and what it read. */
  drawn(): Drawn | undefined;
  from(): Prepared;
  /** Shows the tooltip of `item`, or with null the one the plot has without the cursor. */
  tip(item: PlotItem | null): void;
}

/** What `createPlot` holds of the cursor it joined. */
export interface CursorLink {
  /** After each draw: puts the line and the tooltip back. */
  draw(): void;
  /** The keyboard moved to shown point `at`. */
  focus(at: At): void;
  /** Leaves the cursor, with every listener gone and the line and tooltip it showed put away. */
  leave(): void;
}

/** What the container reads of a cursor. */
export interface CursorPlug {
  join(host: CursorHost): CursorLink;
}

/** A place on an axis: a category, a wall-clock time, or a number. */
interface Place {
  readonly on: 'category' | 'time' | 'number';
  readonly value: Category;
  /** The series the keyboard is on, which the other plots show too where they have it. */
  readonly series?: string | undefined;
}
const same = (a: Place | null, b: Place | null): boolean => a?.on === b?.on && a?.value === b?.value && a?.series === b?.series;

const TEXT = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';

/** The axis a plot follows the cursor on: its first x axis, or its first y axis where that one has the categories. None for a plot without x and y. */
function axisOf(p: Prepared): AxisModel | undefined {
  const [x, y] = ['x', 'y'].map((dir) => p.axes.find((a) => a.dir === dir));
  return x && y && numeric(x.info.scale) && !numeric(y.info.scale) ? y : x;
}
const kindOf = (a: AxisModel): Place['on'] => (a.info.scale === 'time' ? 'time' : numeric(a.info.scale) ? 'number' : 'category');

/** Point `i`'s x on a time or number axis, NaN without one. */
const xOf = (p: SeriesPoints, i: number): number => {
  const at = p.at?.(i);
  return typeof at === 'number' ? at : at !== null && typeof at === 'object' ? at.time : Number.NaN;
};

/** The point of `p` nearest to `v`, its points being in x order. */
function nearest(p: SeriesPoints, v: number): number {
  let [lo, hi] = [0, p.length - 1];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xOf(p, mid) < v) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && v - xOf(p, lo - 1) <= xOf(p, lo) - v ? lo - 1 : lo;
}

/** The shown point of `d` at `place` on axis `a`: of the place's series first, else of the first series with one. */
export function pointAtPlace(d: Drawn, a: AxisModel, place: Place): At | null {
  const mine = (s: number): boolean => d.shown[s]!.entry[a.dir] === a.info.id;
  const found: At[] = [];
  if (place.on === 'category') {
    const c = a.info.categories.indexOf(place.value);
    if (c >= 0) pointsAt(d, c).forEach((index, series) => index !== null && mine(series) && d.shown[series]!.axis === a.info && found.push({ series, index }));
  } else {
    // Only kinds whose points a pointer finds by x alone: the nearest x of a scatter can be far off in y.
    const near = d.shown.flatMap(({ points, entry }, series) => (mine(series) && entry.kind.hit === 'x' && points.at && points.length > 0 ? [{ series, index: nearest(points, place.value as number) }] : []));
    const gap = (p: At): number => Math.abs(xOf(d.shown[p.series]!.points, p.index) - (place.value as number));
    const least = Math.min(...near.map(gap));
    found.push(...near.filter((p) => gap(p) === least));
  }
  return found.find((p) => d.shown[p.series]!.id === place.series) ?? found[0] ?? null;
}

/** The place under a pointer at left-to-right svg px (x, y) of `d`: a category, or the nearest point's x where a line has one there, else the x itself. */
export function placeAt(d: Drawn, a: AxisModel, x: number, y: number): Place | null {
  const { area } = d.frame;
  if (x < area.x || x > area.x + area.width || y < area.y || y > area.y + area.height) return null;
  const value = d.frame[a.dir](a.info.id).invert(a.dir === 'x' ? x : y);
  if (value === undefined) return null;
  const raw: Place = { on: kindOf(a), value };
  const at = raw.on === 'category' ? null : pointAtPlace(d, a, raw);
  return at ? { ...raw, value: xOf(d.shown[at.series]!.points, at.index) } : raw;
}

/** The place of shown point `at`, or null for one the axis does not hold. */
function placeOf(d: Drawn, a: AxisModel, { series, index }: At): Place | null {
  const { points, axis, id } = d.shown[series]!;
  const on = kindOf(a);
  if (on === 'category') return axis === a.info && points.category ? { on, value: a.info.categories[points.category(index)]!, series: id } : null;
  const value = xOf(points, index);
  return Number.isNaN(value) ? null : { on, value, series: id };
}

/**
 * A cursor for several plots: pass one object in the `cursor` of each. Where the pointer or the keyboard is in one of
 * them, the others show a line and their tooltip at the same category, time, or number. `update({ cursor: undefined })`
 * or `destroy()` takes a plot out.
 */
export function plotCursor(): PlotCursor {
  /** Each plot's own way to show a place; the plot the place came from shows its tooltip itself. */
  const members = new Map<object, (place: Place | null, own: boolean) => void>();
  let place: Place | null = null;
  let source: object | null = null;
  /** The place Escape put away, which shows again only once the reader was at another. */
  let dismissed: Place | null = null;
  const go = (from: object, next: Place | null): void => {
    if (next && same(next, dismissed)) return;
    if (next) dismissed = null;
    if (from === source && same(next, place)) return;
    [source, place] = [from, next];
    for (const [member, show] of members) show(place, member === from);
  };

  const plug: CursorPlug = {
    join({ box, svg, rtl, drawn, from, tip }) {
      const me = {};
      const doc = box.ownerDocument;
      let line: Element | undefined;
      /** Whether the tooltip shown is the cursor's. */
      let tipped = false;
      const show = (next: Place | null, own: boolean): void => {
        line?.remove();
        const d = drawn();
        const a = d && !d.empty ? axisOf(from()) : undefined;
        const at = next && a && kindOf(a) === next.on ? pxAt(d!, a, next) : null;
        if (at !== null) {
          const { x, y, width, height } = d!.frame.area;
          const mark = { kind: 'line', ...(a!.dir === 'x' ? { x1: at, y1: y, x2: at, y2: y + height } : { x1: x, y1: at, x2: x + width, y2: at }), stroke: TEXT, dash: [4, 3] } as const;
          line = svgMarks(doc, rtl ? mirror([mark], d!.width) : [mark])[0]!;
          line.setAttribute('class', 'fs-plot-link');
          line.setAttribute('pointer-events', 'none');
          svg.append(line);
        }
        if (own) return void (tipped = false);
        const point = at === null ? null : pointAtPlace(d!, a!, next!);
        if (point || tipped) tip(point && itemOf(d!.shown, point));
        tipped = point !== null;
      };
      members.set(me, show);

      const off = new AbortController();
      const { signal } = off;
      let by: 'pointer' | 'key' = 'pointer';
      const move = (e: PointerEvent): void => {
        if ((e.target as Element).closest('.fs-chart-tooltip')) return;
        const d = drawn();
        const a = d && !d.empty ? axisOf(from()) : undefined;
        if (!a) return;
        const [x, y] = svgPoint(svg, e);
        by = 'pointer';
        go(me, placeAt(d!, a, rtl ? d!.width - x : x, y));
      };
      box.addEventListener('pointermove', move, { signal });
      box.addEventListener('pointerdown', move, { signal });
      // As for the tooltip: a touch leaves when the finger lifts, and what it showed stays until a tap elsewhere.
      box.addEventListener('pointerleave', (e) => source === me && by === 'pointer' && e.pointerType !== 'touch' && go(me, null), { signal });
      svg.addEventListener('blur', () => source === me && by === 'key' && go(me, null), { signal });
      doc.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !place || source !== me) return;
        const was = place;
        go(me, null);
        dismissed = was;
      }, { signal });
      show(place, false);

      return {
        draw: () => show(place, source === me),
        focus(at) {
          const d = drawn();
          const a = d && axisOf(from());
          by = 'key';
          if (a) go(me, placeOf(d!, a, at));
        },
        leave() {
          off.abort();
          if (source === me) go(me, null);
          show(null, false);
          members.delete(me);
        },
      };
    },
  };
  return plug as unknown as PlotCursor;
}

/** Where `place` is along `a` in left-to-right px, or null outside the area, such as out of a zoomed view. */
function pxAt(d: Drawn, a: AxisModel, { value }: Place): number | null {
  const at = a.dir === 'x' ? d.layout.x(a.info.id)(value as string | WallTime) : d.layout.y(a.info.id)(value as string);
  const [lo, length] = a.dir === 'x' ? [d.frame.area.x, d.frame.area.width] : [d.frame.area.y, d.frame.area.height];
  return at >= lo - 0.5 && at <= lo + length + 0.5 ? at : null;
}
