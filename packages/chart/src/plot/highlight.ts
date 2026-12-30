/**
 * Highlight and fade: what a highlighted point changes in the last draw list, without the DOM. The
 * container fades series marks by opacity and draws the rest as marks of their own: an axis band under the grid, an
 * axis line above the series, and the point's outline and the axis value above everything. Kinds know nothing of it.
 */
import { mirror, type Mark, type PlotMark } from './draw.ts';
import { sharedFinder, type PointerSearch } from './hit.ts';
import type { Drawn, Prepared } from './layout.ts';
import { atOf, type At, type PlotItem } from './points.ts';
import { polar, sector } from './shape.ts';
import { svgMarks } from './svg.ts';

/** What a highlighted point lights and fades. */
export interface PlotHighlightOptions {
  /** What is highlighted: `item` the point, `series` its whole series, `none` nothing. Default `item`, which outlines the point. */
  readonly scope?: 'item' | 'series' | 'none';
  /** What fades: `series` the rest of the point's series, `global` everything not highlighted, `none` nothing. Default `none`. */
  readonly fade?: 'series' | 'global' | 'none';
  /**
   * On the point's band or point axis: `band` shades its category, `line` draws a line through it; both name the
   * category on the axis. Default `none`.
   */
  readonly axis?: 'line' | 'band' | 'none';
}

/** A faded mark's opacity, as a share of its own. */
export const FADE = 0.3;
const TEXT = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#ffffff))';
const AREA = 'var(--fs-chart-area,var(--fs-muted,#eef2ff))';
/** px of the axis value label: its height, and its padding on each side of the text. */
const TAG = 16;
const PAD = 4;

/** What a highlight draws over the last draw. */
export interface Lit {
  /** The opacity of each series layer mark, `marks[from + k]`; undefined keeps the mark's own. Empty without fade. */
  readonly opacity: readonly (number | undefined)[];
  /** Under the grid (layer 1): the axis band. */
  readonly under: readonly Mark[];
  /** Above the series (layer 4): the axis line. */
  readonly between: readonly Mark[];
  /** Above everything (layer 8): the point's outline, which the keyboard cursor's ring replaces on its own point. */
  readonly outline: readonly Mark[];
  /** Above everything (layer 8): the axis value. */
  readonly over: readonly Mark[];
}

/**
 * What highlighting `at`, a shown point of the draw `d` of `p`, draws under `o` in a plot `width` px wide, with text
 * measured by `measure`. A series mark is highlighted when its series is the point's and it is the point or draws no
 * one point; it fades, unless highlighted, under `global` fade or under `series` fade in the point's series.
 */
export function highlightOf(p: Prepared, d: Drawn, at: At | null, o: Required<PlotHighlightOptions>, width: number, measure: (text: string) => number): Lit {
  const [from, to] = d.layer;
  const layer = d.marks.slice(from, to);
  const shown = at && !d.empty && at.index < (d.shown[at.series]?.points.length ?? 0) ? at : null;
  const lit = (m: Mark, at: At): boolean => {
    const s = m.item?.series ?? m.series;
    return o.scope !== 'none' && s === at.series && (o.scope === 'series' || !m.item || m.item.index === at.index);
  };
  // Every mark's opacity, its own where nothing fades, so a cleared highlight puts back what an earlier one faded.
  const opacity =
    o.fade === 'none'
      ? []
      : layer.map((m) => {
          const own = m.kind === 'text' || m.kind === 'clip' ? undefined : m.opacity;
          const fades = shown && !lit(m, shown) && (o.fade === 'global' || (m.item?.series ?? m.series) === shown.series);
          return fades ? (own ?? 1) * FADE : own;
        });
  if (!shown) return { opacity, under: [], between: [], outline: [], over: [] };
  at = shown;
  const points = d.shown[at.series]!.points;
  // The point's own marks, outlined where they are drawn; without any (sampled away, bulk dots), its outline or box.
  const mine = o.scope === 'item' ? layer.filter((m) => m.item?.series === at.series && m.item.index === at.index) : [];
  const outlines = mine.flatMap((m): Mark[] => {
    if (m.kind === 'text' || m.kind === 'clip' || m.kind === 'dots') return [];
    const { item: _item, series: _series, opacity: _opacity, dash: _dash, ...shape } = m;
    return [{ ...shape, fill: 'none', stroke: TEXT, strokeWidth: 2 }];
  });
  const ltr: { under: Mark[]; between: Mark[]; outline: Mark[]; over: Mark[] } = { under: [], between: [], outline: [], over: [] };
  if (o.scope === 'item' && outlines.length === 0) {
    const shape = points.shape?.(at.index);
    const b = points.box(at.index);
    const ring = { fill: 'none', stroke: TEXT, strokeWidth: 2 } as const;
    ltr.outline.push(
      shape
        ? { kind: 'path', d: shape, ...ring }
        : d.shown[at.series]!.entry.kind.hit === 'nearest'
          ? { kind: 'circle', cx: b.x + b.width / 2, cy: b.y + b.height / 2, r: Math.max(b.width, b.height) / 2 + 2, ...ring }
          : { kind: 'rect', ...b, ...ring },
    );
  }
  if (o.axis !== 'none') axisMarks(p, d, at, o.axis, width, measure, ltr);
  const flip = (marks: Mark[]): readonly Mark[] => (d.layout.rtl ? mirror(marks, width) : marks);
  return { opacity, under: flip(ltr.under), between: flip(ltr.between), outline: [...outlines, ...flip(ltr.outline)], over: flip(ltr.over) };
}

/** The axis band or line through the category of `at`, and its value on the axis, in left-to-right px, into `out`. */
function axisMarks(p: Prepared, d: Drawn, at: At, kind: 'line' | 'band', width: number, measure: (text: string) => number, out: { under: Mark[]; between: Mark[]; over: Mark[] }): void {
  const s = d.shown[at.series]!;
  const c = s.points.category?.(at.index);
  const axis = s.axis && p.axes.find((a) => a.info === s.axis);
  if (!axis || c === undefined || c < 0) return;
  const { area, center } = d.layout;
  const cats = axis.info.categories;
  const value = cats[c]!;
  const id = axis.info.id;
  if (axis.dir === 'rotation' || axis.dir === 'radius') {
    const outer = area.width / 2;
    if (axis.dir === 'rotation') {
      const at = d.layout.rotation(id);
      const angle = at(value);
      const step = cats.length > 1 ? Math.abs(at(cats[1]!) - at(cats[0]!)) : 360;
      if (kind === 'band') out.under.push({ kind: 'path', d: sector(center.x, center.y, 0, outer, angle - step / 2, angle + step / 2), fill: AREA });
      else {
        const [x2, y2] = polar(center.x, center.y, outer, angle);
        out.between.push({ kind: 'line', x1: center.x, y1: center.y, x2, y2, stroke: TEXT, dash: [4, 3] });
      }
    } else {
      const at = d.layout.radius(id);
      const r = at(value);
      const step = cats.length > 1 ? Math.abs(at(cats[1]!) - at(cats[0]!)) : outer;
      if (kind === 'band') out.under.push({ kind: 'path', d: sector(center.x, center.y, Math.max(0, r - step / 2), Math.min(outer, r + step / 2), 0, 360), fill: AREA });
      else out.between.push({ kind: 'circle', cx: center.x, cy: center.y, r, stroke: TEXT, dash: [4, 3] });
    }
    return;
  }
  const across = axis.dir === 'x';
  const at2 = across ? d.layout.x(id) : d.layout.y(id);
  const mid = at2(value);
  const [lo, hi] = across ? [area.x, area.x + area.width] : [area.y, area.y + area.height];
  const step = cats.length > 1 ? Math.abs(at2(cats[1]!) - at2(cats[0]!)) : hi - lo;
  const [a, b] = [Math.max(lo, mid - step / 2), Math.min(hi, mid + step / 2)];
  if (kind === 'band') out.under.push(across ? { kind: 'rect', x: a, y: area.y, width: b - a, height: area.height, fill: AREA } : { kind: 'rect', x: area.x, y: a, width: area.width, height: b - a, fill: AREA });
  else out.between.push(across ? { kind: 'line', x1: mid, y1: area.y, x2: mid, y2: area.y + area.height, stroke: TEXT, dash: [4, 3] } : { kind: 'line', x1: area.x, y1: mid, x2: area.x + area.width, y2: mid, stroke: TEXT, dash: [4, 3] });
  if (axis.position === 'none') return;
  const text = axis.info.text(value);
  const w = measure(text) + 2 * PAD;
  const box = across
    ? { x: Math.min(Math.max(0, mid - w / 2), width - w), y: axis.position === 'top' ? area.y - TAG - 2 : area.y + area.height + 2 }
    : { x: axis.position === 'end' ? area.x + area.width + 2 : Math.max(0, area.x - w - 2), y: mid - TAG / 2 };
  const tag: PlotMark[] = [
    { kind: 'rect', ...box, width: w, height: TAG, radius: 2, fill: TEXT },
    { kind: 'text', x: box.x + w / 2, y: box.y + TAG / 2, text, anchor: 'middle', baseline: 'central', fill: SURFACE },
  ];
  out.over.push(...tag);
}

declare const HIGHLIGHT: unique symbol;
/** A highlight `plotHighlight` makes. Pass it in the plot's `highlight`; it has no members to read. */
export interface PlotHighlight {
  readonly [HIGHLIGHT]: true;
}

/** What the plot gives its highlight. */
export interface HighlightHost {
  readonly doc: Document;
  readonly svg: SVGSVGElement;
  /** The element the canvas layer and its `.fs-plot-under` svg are in. */
  readonly box: HTMLElement;
  measure(text: string): number;
  /** The last draw, or undefined while loading. */
  drawn(): Drawn | undefined;
  /** What the last draw read. */
  from(): Prepared;
  /** The svg elements of the last draw list, one per mark while the series layer is in the svg. */
  els(): readonly SVGElement[];
  /** Whether the last draw put the series layer on a canvas. */
  onCanvas(): boolean;
  width(): number;
  /** The highlighted point. */
  item(): PlotItem | null | undefined;
  /** The keyboard cursor's point, which draws its own ring. */
  cursor(): At | null;
  /** The pointer moved onto `at`, or off every point. */
  point(at: At | null): void;
  /** The pointer search the plot's tooltip uses too. */
  readonly pointer: PointerSearch;
}

/** What the container reads of a highlight. */
export interface HighlightPlug {
  /** Called once, before the first draw: listens to the pointer and gives the function that paints the highlighted point over the last draw. */
  mount(h: HighlightHost): () => void;
}

/**
 * Lights the point under the pointer or the keyboard cursor and fades the rest as `options` say, and
 * reports it in `onHighlightChange`. A factory value, so a plot without it never carries this file or the pointer search.
 */
export function plotHighlight(options: PlotHighlightOptions = {}): PlotHighlight {
  const o: Required<PlotHighlightOptions> = { scope: 'item', fade: 'none', axis: 'none', ...options };
  const plug: HighlightPlug = { mount: (h) => highlighter(h, o) };
  return plug as unknown as PlotHighlight;
}

function highlighter(h: HighlightHost, o: Required<PlotHighlightOptions>): () => void {
  const { doc, svg, box } = h;
  let decor: SVGElement[] = [];
  svg.addEventListener('pointermove', (e) => {
    const d = h.drawn();
    if (!d || d.empty) return;
    const r = svg.getBoundingClientRect();
    h.point(sharedFinder(h.pointer, h.from(), d, h.width())(e.clientX - r.left, e.clientY - r.top));
  });
  svg.addEventListener('pointerleave', () => h.point(null));
  svg.addEventListener('blur', () => h.point(null));
  return () => {
    for (const e of decor) e.remove();
    decor = [];
    const drawn = h.drawn();
    if (!drawn) return;
    const [els, onCanvas, item, cursor] = [h.els(), h.onCanvas(), h.item(), h.cursor()];
    const lit = atOf(drawn.shown, item);
    // A zoomed plot draws its series in one clip mark (layout.ts): its items and their elements are the series layer.
    const [at, end] = drawn.layer;
    const wrap = !onCanvas && end - at === 1 && drawn.zoom.some((z) => z.view) ? drawn.marks[at] : undefined;
    const clipped = wrap?.kind === 'clip' ? { marks: wrap.items as readonly Mark[], els: [...els[at]!.children] as SVGElement[] } : undefined;
    const l = highlightOf(h.from(), clipped ? { ...drawn, marks: clipped.marks, layer: [0, clipped.marks.length] } : drawn, lit, o, h.width(), h.measure);
    const [from, to] = clipped ? [0, end] : drawn.layer;
    const layerEls = clipped?.els ?? els;
    // The canvas is not painted again on a highlight: it keeps its marks unfaded, and the outline goes on the svg.
    if (!onCanvas)
      l.opacity.forEach((op, k) => {
        if (op === undefined) layerEls[from + k]?.removeAttribute('opacity');
        else layerEls[from + k]?.setAttribute('opacity', String(Math.round(op * 100) / 100));
      });
    const elements = (marks: readonly Mark[]): SVGElement[] => svgMarks(doc, marks).map((e) => (e.setAttribute('class', 'fs-plot-highlight'), e));
    const ringed = cursor && cursor.series === lit?.series && cursor.index === lit.index;
    const [under, between, over] = [elements(l.under), elements(l.between), elements([...(ringed ? [] : l.outline), ...l.over])];
    (box.querySelector('.fs-plot-under') ?? svg).prepend(...under);
    const above = onCanvas ? svg.firstChild : (els[to] ?? null);
    for (const e of between) svg.insertBefore(e, above);
    svg.append(...over);
    decor = [...under, ...between, ...over];
  };
}
