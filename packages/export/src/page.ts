import { pathCommands, type Scene, type SceneClip, type SceneGroup, type SceneItem } from './scene.ts';
import type { MissingGlyph } from './text.ts';

export type PageSize = 'A4' | 'A3' | 'A2' | 'A1' | 'A0' | 'Letter' | 'Tabloid' | 'ANSI C' | 'ANSI D' | 'ANSI E' | { readonly width: number; readonly height: number };

export interface PageOptions {
  /** Portrait sheet in CSS px. Default `'A4'`. */
  readonly size?: PageSize;
  /** `'landscape'` turns the sheet a quarter. Default `'portrait'`. */
  readonly orientation?: 'portrait' | 'landscape';
  /** Px on every side. Default 48 (0.5 in). */
  readonly margin?: number;
  /**
   * Scene px to page px, `'fit-width'` to fit the scene width in the content box, or `{ pages }` for the largest scale
   * that needs no more than that many pages. Default 1.
   */
  readonly scale?: number | 'fit-width' | { readonly pages: number };
  /** Drawn under the drawing on every page, inside the margins: `pageFrame` makes one with a title block. */
  readonly frame?: PageFrame;
}

/** What every page draws under its part of the scene, in page px from the start of the box it is given. */
export interface PageFrame {
  /** The height the frame takes at `width`. The drawing gets what is left. */
  height(scene: Scene, width: number): number;
  /** The items of page `page` of `pages`, counted from 1, with (0, 0) at the top left of the frame. */
  draw(scene: Scene, width: number, page: number, pages: number): { readonly items: readonly SceneItem[]; readonly missing?: readonly MissingGlyph[] };
}

const MM = 96 / 25.4;
const SHEETS = {
  A4: { width: 210 * MM, height: 297 * MM },
  A3: { width: 297 * MM, height: 420 * MM },
  A2: { width: 420 * MM, height: 594 * MM },
  A1: { width: 594 * MM, height: 841 * MM },
  A0: { width: 841 * MM, height: 1189 * MM },
  Letter: { width: 816, height: 1056 },
  Tabloid: { width: 1056, height: 1632 },
  'ANSI C': { width: 1632, height: 2112 },
  'ANSI D': { width: 2112, height: 3264 },
  'ANSI E': { width: 3264, height: 4224 },
} as const;
/** Page px between the drawing and the frame under it. */
const FRAME_GAP = 12;
/** Bounds slack for a path arrow head, which the writer draws past the last point. Over-including is harmless: the page clip cuts it. */
const ARROW = 10;

/** A scene rectangle as edges. */
export interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** Scene box `from` drawn with its top left at page point (`x`, `y`). */
export interface Region {
  readonly from: Box;
  readonly x: number;
  readonly y: number;
}

/** Page size, scale and, per page, the scene regions it shows. Region order is header corner, top header, start header, body, and the repeated band under them. */
export interface PageLayout {
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly pages: readonly (readonly Region[])[];
}

/** Cuts [start, end] into strips at most `room` long, each ending at the farthest mark that fits or, without one, at `room`. */
function strips(start: number, end: number, room: number, marks: readonly number[]): [number, number][] {
  const sorted = [...marks].sort((a, b) => a - b);
  const out: [number, number][] = [];
  // Forced cuts add up `room`, so a scene exactly n rooms long ends a rounding error past the nth limit.
  const slack = 1e-9 * Math.max(room, Math.abs(end));
  let from = start;
  do {
    const limit = from + room;
    // Limit: linear mark scan per strip, binary search if band lists reach 10^5
    const to = limit + slack >= end ? Math.max(end, from) : (sorted.findLast((m) => m > from && m <= limit + slack) ?? limit);
    out.push([from, to]);
    from = to;
  } while (from < end);
  return out;
}

/** The strips of a scene with this much room beside and under its repeated headers. */
function cuts(scene: Scene, roomX: number, roomY: number): { readonly columns: [number, number][]; readonly rows: [number, number][] } {
  // Columns run in u, the distance from the start edge, so an RTL scene pages from right to left.
  const W = scene.width;
  const marks = scene.direction === 'rtl' ? scene.bands.columns.map((x) => W - x) : scene.bands.columns;
  return { columns: strips(scene.repeat.start, W, roomX, marks), rows: strips(scene.repeat.top, scene.height - (scene.repeat.bottom ?? 0), roomY, scene.bands.rows) };
}

/** The largest scale at which the scene takes at most `pages` pages with a content box of `boxW` x `boxH`. */
function fitPages(scene: Scene, pages: number, boxW: number, boxH: number): number {
  if (!(Number.isInteger(pages) && pages >= 1)) throw new RangeError(`pages must be a positive integer: ${pages}`);
  const fits = (k: number): boolean => {
    const [roomX, roomY] = [boxW / k - scene.repeat.start, boxH / k - scene.repeat.top - (scene.repeat.bottom ?? 0)];
    if (!(roomX > 0 && roomY > 0)) return false;
    const { columns, rows } = cuts(scene, roomX, roomY);
    return columns.length * rows.length <= pages;
  };
  // The whole scene on one page always fits, but for a rounding error in the last digit.
  let low = Math.min(boxW / scene.width, boxH / scene.height) * (1 - 1e-12);
  if (!(low > 0 && Number.isFinite(low))) throw new RangeError(`a scene of ${scene.width} x ${scene.height} px cannot be fitted`);
  let high = low * 2;
  while (fits(high) && high < 1e6) [low, high] = [high, high * 2];
  // Limit: cuts at rows and ticks make the page count jump, so a narrow larger scale that also fits can be passed over.
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (fits(mid)) low = mid;
    else high = mid;
  }
  return low;
}

export function pageLayout(scene: Scene, options: PageOptions = {}): PageLayout {
  const { size = 'A4', orientation = 'portrait', margin = 48, scale = 1, frame } = options;
  if (typeof size === 'string' && !Object.hasOwn(SHEETS, size)) throw new RangeError(`unknown page size: ${size}`);
  if (orientation !== 'portrait' && orientation !== 'landscape') throw new RangeError(`unknown orientation: ${orientation}`);
  const sheet = typeof size === 'string' ? SHEETS[size] : size;
  if (!(sheet.width > 0 && sheet.height > 0 && Number.isFinite(sheet.width) && Number.isFinite(sheet.height))) {
    throw new RangeError(`page size must be positive and finite: ${sheet.width} x ${sheet.height}`);
  }
  const [width, height] = orientation === 'landscape' ? [sheet.height, sheet.width] : [sheet.width, sheet.height];
  if (!(margin >= 0 && margin * 2 < Math.min(width, height))) throw new RangeError(`margin ${margin} leaves no content box on a ${width} x ${height} page`);
  const framed = frame ? frame.height(scene, width - 2 * margin) + FRAME_GAP : 0;
  // The content box, the frame at the bottom taken off.
  const [boxW, boxH] = [width - 2 * margin, height - 2 * margin - framed];
  if (!(boxH > 0)) throw new RangeError(`the frame is ${framed} px high and leaves no room on a ${width} x ${height} page`);
  const k = scale === 'fit-width' ? boxW / scene.width : typeof scale === 'object' ? fitPages(scene, scale.pages, boxW, boxH) : scale;
  if (!(k > 0 && Number.isFinite(k))) throw new RangeError(`scale must be positive and finite: ${k}`);
  const { top, start, bottom = 0 } = scene.repeat;
  // Fit-width room is the scene width by definition. Dividing the content width by k can land 1 ulp short.
  const roomX = (scale === 'fit-width' ? scene.width : boxW / k) - start;
  const roomY = boxH / k - top - bottom;
  if (!(roomX > 0 && roomY > 0)) throw new RangeError(`repeated headers (${start} x ${top + bottom} px) leave no room on the page at scale ${k}`);

  const rtl = scene.direction === 'rtl';
  const W = scene.width;
  const { columns, rows } = cuts(scene, roomX, roomY);
  const region = (u0: number, u1: number, y0: number, y1: number, offU: number, offY: number): Region[] => {
    if (!(u1 > u0 && y1 > y0)) return [];
    const y = margin + offY;
    return rtl
      ? [{ from: { x0: W - u1, y0, x1: W - u0, y1 }, x: width - margin - offU - k * (u1 - u0), y }]
      : [{ from: { x0: u0, y0, x1: u1, y1 }, x: margin + offU, y }];
  };
  const pages = columns.flatMap(([u0, u1]) =>
    rows.map(([y0, y1]) => [
      ...region(0, start, 0, top, 0, 0),
      ...region(u0, u1, 0, top, k * start, 0),
      ...region(0, start, y0, y1, 0, k * top),
      ...region(u0, u1, y0, y1, k * start, k * top),
      ...region(0, start, scene.height - bottom, scene.height, 0, k * (top + y1 - y0)),
      ...region(u0, u1, scene.height - bottom, scene.height, k * start, k * (top + y1 - y0)),
    ]),
  );
  return { width, height, scale: k, pages };
}

/**
 * Page group fragment to the scene group it was cut from. A group split over the repeated headers and the body becomes one
 * fragment per region; the PDF structure tree joins fragments of one scene group back into one element per page.
 */
export const origins = new WeakMap<SceneGroup, SceneGroup>();

/** Page px to 3 decimals without exponent form, so SVG and PDF writers can copy path numbers as they are. */
const decimal = (n: number) => String(+n.toFixed(3));

/** Over-approximate scene bounds of an item, or null for an empty group. */
function bounds(item: SceneItem, rtl: boolean, cache: WeakMap<SceneItem, Box | null>): Box | null {
  const hit = cache.get(item);
  if (hit !== undefined) return hit;
  let box: Box | null;
  switch (item.kind) {
    case 'rect': {
      const p = item.stroke === undefined ? 0 : (item.strokeWidth ?? 1) / 2;
      box = { x0: item.x - p, y0: item.y - p, x1: item.x + item.width + p, y1: item.y + item.height + p };
      break;
    }
    case 'line': {
      const p = item.strokeWidth / 2;
      box = { x0: Math.min(item.x1, item.x2) - p, y0: Math.min(item.y1, item.y2) - p, x1: Math.max(item.x1, item.x2) + p, y1: Math.max(item.y1, item.y2) + p };
      break;
    }
    case 'path': {
      // Bezier curves stay inside their control points' hull, so the point bounds hold them.
      const n = pathCommands(item.d).flatMap(([, args]) => args);
      const xs = n.filter((_, i) => i % 2 === 0);
      const ys = n.filter((_, i) => i % 2 === 1);
      const p = (item.stroke === undefined ? 0 : (item.strokeWidth ?? 1) / 2) + (item.arrow ? ARROW : 0);
      box = xs.length ? { x0: Math.min(...xs) - p, y0: Math.min(...ys) - p, x1: Math.max(...xs) + p, y1: Math.max(...ys) + p } : null;
      break;
    }
    case 'text': {
      // Without font ascent and descent, take a full size above the baseline and half below.
      const w = item.width;
      const left = item.anchor === 'middle' ? item.x - w / 2 : (item.anchor === 'end') !== rtl ? item.x - w : item.x;
      box = { x0: left, y0: item.y - item.size, x1: left + w, y1: item.y + item.size / 2 };
      break;
    }
    case 'image':
    case 'clip':
      box = { x0: item.x, y0: item.y, x1: item.x + item.width, y1: item.y + item.height };
      break;
    case 'group': {
      const boxes = item.items.map((i) => bounds(i, rtl, cache)).filter((b) => b !== null);
      box = boxes.length
        ? { x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)), x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)) }
        : null;
      break;
    }
  }
  cache.set(item, box);
  return box;
}

/** `item` moved and scaled from `region.from` onto the page; a clip or group holds `inner`, its children already placed. */
function move(item: SceneItem, region: Region, k: number, inner: SceneItem[]): SceneItem {
  const { from } = region;
  const X = (x: number) => region.x + k * (x - from.x0);
  const Y = (y: number) => region.y + k * (y - from.y0);
  const L = (v: number) => v * k;
  const stroke = <T extends { readonly strokeWidth?: number; readonly dash?: readonly number[] }>(item: T): T => ({
    ...item,
    ...(item.strokeWidth === undefined ? {} : { strokeWidth: L(item.strokeWidth) }),
    ...(item.dash === undefined ? {} : { dash: item.dash.map(L) }),
  });
  switch (item.kind) {
    case 'rect':
      return { ...stroke(item), x: X(item.x), y: Y(item.y), width: L(item.width), height: L(item.height), ...(item.radius === undefined ? {} : { radius: L(item.radius) }) };
    case 'line':
      return { ...stroke(item), x1: X(item.x1), y1: Y(item.y1), x2: X(item.x2), y2: Y(item.y2) };
    case 'path': {
      const d = pathCommands(item.d)
        .map(([c, args]) => [c, ...args.map((v, i) => decimal(i % 2 ? Y(v) : X(v)))].join(' '))
        .join(' ');
      return { ...stroke(item), d };
    }
    case 'text':
      return { ...item, x: X(item.x), y: Y(item.y), size: L(item.size), width: L(item.width), runs: item.runs.map((r) => ({ ...r, width: L(r.width) })) };
    case 'image':
      return { ...item, x: X(item.x), y: Y(item.y), width: L(item.width), height: L(item.height) };
    case 'clip':
      return { ...item, x: X(item.x), y: Y(item.y), width: L(item.width), height: L(item.height), items: inner };
    case 'group': {
      const fragment = { ...item, items: inner };
      origins.set(fragment, origins.get(item) ?? item);
      return fragment;
    }
  }
}

type Span = readonly [number, number];

/** The run of `spans` (sorted, not overlapping) that overlap the open interval (lo, hi), as [first, end). */
function overlap(spans: readonly Span[], lo: number, hi: number): [number, number] {
  let a = 0;
  for (let b = spans.length; a < b; ) {
    const m = (a + b) >> 1;
    if (spans[m]![1] > lo) b = m;
    else a = m + 1;
  }
  let end = a;
  while (end < spans.length && spans[end]![0] < hi) end++;
  return [a, end];
}

/**
 * Finds the regions a box overlaps. Region boxes tile the scene: their distinct x spans and y spans do not overlap, so a
 * box's regions are the cells of one run of x spans by one run of y spans.
 */
function regionIndex(regions: readonly Region[]): (box: Box) => number[] {
  const axis = (pick: (b: Box) => Span) => {
    const spans = [...new Map(regions.map((r) => [pick(r.from).join(' '), pick(r.from)])).values()].sort((p, q) => p[0] - q[0]);
    const at = new Map(spans.map((s, i) => [s.join(' '), i]));
    return { spans, of: (b: Box) => at.get(pick(b).join(' '))! };
  };
  const xs = axis((b) => [b.x0, b.x1]);
  const ys = axis((b) => [b.y0, b.y1]);
  const cells: number[][] = [];
  regions.forEach((r, i) => (cells[xs.of(r.from) * ys.spans.length + ys.of(r.from)] ??= []).push(i));
  return (box) => {
    const [x0, x1] = overlap(xs.spans, box.x0, box.x1);
    const [y0, y1] = overlap(ys.spans, box.y0, box.y1);
    const out: number[] = [];
    for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) out.push(...(cells[x * ys.spans.length + y] ?? []));
    return out;
  };
}

/**
 * Cuts a scene into pages. Each page is a scene of the page size whose items are one clip per region
 * (repeated headers, then the body strip), holding the overlapping scene items moved and scaled into
 * page px, and what `frame` draws under them. Pages run down the row strips first, then across the column strips from
 * the start edge.
 */
export function paginate(scene: Scene, options: PageOptions = {}): Scene[] {
  const { width, height, scale: k, pages } = pageLayout(scene, options);
  const rtl = scene.direction === 'rtl';
  const cache = new WeakMap<SceneItem, Box | null>();
  const regions = pages.flat();
  const find = regionIndex(regions);
  /** The label of a `held` clip at the start of the clip's part in `page`, or nothing where it was moved and does not fit. */
  const held = (clip: SceneClip, page: Box): readonly SceneItem[] => {
    const end = clip.x + clip.width;
    const dx = rtl ? Math.min(0, page.x1 - end) : Math.max(0, page.x0 - clip.x);
    if (!dx) return clip.items;
    const moved = clip.items.map((item) => move(item, { from: { x0: 0, y0: 0, x1: 0, y1: 0 }, x: dx, y: 0 }, 1, []));
    return moved.every((item) => {
      const b = bounds(item, rtl, cache);
      return !b || (rtl ? b.x0 >= Math.max(clip.x, page.x0) : b.x1 <= Math.min(end, page.x1));
    }) ? moved : [];
  };
  // One walk of the scene: an item goes to the regions its bounds overlap among those its clip or group reached, so
  // groups and clips keep only overlapping children.
  const place = (items: readonly SceneItem[], on: ReadonlySet<number>): Map<number, SceneItem[]> => {
    const out = new Map<number, SceneItem[]>();
    for (const item of items) {
      const b = bounds(item, rtl, cache);
      const hits = b ? find(b).filter((r) => on.has(r)) : [];
      if (!hits.length) continue;
      const inner = item.kind === 'clip' && item.held ? new Map(hits.map((r) => [r, place(held(item, regions[r]!.from), new Set([r])).get(r) ?? []])) : item.kind === 'clip' || item.kind === 'group' ? place(item.items, new Set(hits)) : null;
      for (const r of inner ? inner.keys() : hits) {
        const placed = move(item, regions[r]!, k, inner?.get(r) ?? []);
        const list = out.get(r);
        if (list) list.push(placed);
        else out.set(r, [placed]);
      }
    }
    return out;
  };
  const placed = place(scene.items, new Set(regions.keys()));
  let r = 0;
  const { frame, margin = 48 } = options;
  const frameW = width - 2 * margin;
  const frameY = frame ? height - margin - frame.height(scene, frameW) : 0;
  return pages.map((page, i) => {
    const drawn = frame?.draw(scene, frameW, i + 1, pages.length);
    // The frame is in page px, so it moves to its place and keeps its size.
    const at: Region = { from: { x0: 0, y0: 0, x1: frameW, y1: height }, x: margin, y: frameY };
    const lay = (items: readonly SceneItem[]): SceneItem[] => items.map((item) => move(item, at, 1, item.kind === 'clip' || item.kind === 'group' ? lay(item.items) : []));
    const known = new Set(scene.missing.map((m) => m.codePoint));
    return {
      ...scene,
      width,
      height,
      items: [
        ...page.map((region) => ({
          kind: 'clip' as const,
          x: region.x,
          y: region.y,
          width: k * (region.from.x1 - region.from.x0),
          height: k * (region.from.y1 - region.from.y0),
          items: placed.get(r++) ?? [],
        })),
        ...lay(drawn?.items ?? []),
      ],
      bands: { rows: [], columns: [] },
      repeat: { top: 0, start: 0 },
      ...(drawn?.missing?.length && { missing: [...scene.missing, ...drawn.missing.filter((m) => !known.has(m.codePoint) && known.add(m.codePoint))] }),
    };
  });
}
