/**
 * Output scene: one page-size-independent drawing list that the SVG, PDF, PNG and print writers all
 * read. Coordinates are CSS px (1/96 in) from the scene's top left. `items` order is both drawing
 * order and reading order.
 */
import type { Font } from './font.ts';
import type { MissingGlyph } from './text.ts';

/** Accessible structure of a group. Writers map it to PDF tags and SVG roles. */
export type SceneRole = 'table' | 'row' | 'cell' | 'header' | 'figure' | 'paragraph' | 'artifact';

export interface SceneRect {
  readonly kind: 'rect';
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly radius?: number;
  readonly dash?: readonly number[];
  readonly opacity?: number;
}

export interface SceneLine {
  readonly kind: 'line';
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly stroke: string;
  readonly strokeWidth: number;
  readonly dash?: readonly number[];
  readonly opacity?: number;
}

/**
 * `d` holds absolute `M`, `L`, `C` and `Z` commands only, numbers separated by spaces or commas.
 * `paginate` rejects anything else with a RangeError and writes page numbers to 3 fixed decimals, never in exponent form.
 */
export interface ScenePath {
  readonly kind: 'path';
  readonly d: string;
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly dash?: readonly number[];
  /** Arrow head at the last point. */
  readonly arrow?: boolean;
  readonly opacity?: number;
}

/**
 * A stretch of a text line drawn with one font. `font` indexes the scene's font list; `null` is a blank as wide as the
 * missing glyphs, as `layoutText` gives it.
 */
export interface SceneTextRun {
  readonly font: number | null;
  readonly text: string;
  readonly width: number;
}

/** One line of text. `y` is the baseline, `width` the measured advance sum of `runs`. */
export interface SceneText {
  readonly kind: 'text';
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly size: number;
  readonly weight: 400 | 600 | 700;
  readonly fill: string;
  readonly anchor: 'start' | 'middle' | 'end';
  readonly width: number;
  readonly runs: readonly SceneTextRun[];
}

export interface SceneImage {
  readonly kind: 'image';
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly png: Uint8Array;
  readonly alt?: string;
}

/** Draws `items` cut to the box. */
export interface SceneClip {
  readonly kind: 'clip';
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly items: readonly SceneItem[];
  /**
   * The items are a label of the box, such as the month over its days. `paginate` moves it along to the start of the part
   * of the box that a page shows, and leaves it out where that part has no room for it.
   */
  readonly held?: boolean;
}

export interface SceneGroup {
  readonly kind: 'group';
  readonly role: SceneRole;
  readonly name?: string;
  readonly items: readonly SceneItem[];
}

export type SceneItem = SceneRect | SceneLine | ScenePath | SceneText | SceneImage | SceneClip | SceneGroup;

/** Places `paginate` may cut at: row boundary y values and column or time tick boundary x values. */
export interface SceneBands {
  readonly rows: readonly number[];
  readonly columns: readonly number[];
}

/**
 * Headers every page repeats: `top` is the height of the band at the scene top (column header, time
 * axis), `start` the width of the band at the start edge (frozen columns, lane names), which is the
 * right edge in an RTL scene. `bottom` is the height of the band at the scene end, such as totals, which every page
 * shows under its rows.
 */
export interface SceneRepeat {
  readonly top: number;
  readonly start: number;
  readonly bottom?: number;
}

/** One mark of the drawing and what it means. `border` is the outline of a `bar`, its `color` without one. */
export interface LegendEntry {
  readonly label: string;
  readonly mark: 'bar' | 'line' | 'diamond';
  readonly color: string;
  readonly border?: string;
}

/** A scene, or one page of it after `paginate`. */
export interface Scene {
  readonly width: number;
  readonly height: number;
  readonly direction: 'ltr' | 'rtl';
  /** BCP 47 tag. */
  readonly lang: string;
  readonly title: string;
  /** The fonts `SceneTextRun.font` indexes. */
  readonly fonts: readonly Font[];
  readonly items: readonly SceneItem[];
  readonly bands: SceneBands;
  readonly repeat: SceneRepeat;
  /** What the marks of the drawing mean, for the legend of `pageFrame`. */
  readonly legend?: readonly LegendEntry[];
  /** Characters no font has, from `layoutText`. A page from `paginate` carries the whole scene's list. */
  readonly missing: readonly MissingGlyph[];
}

// The five default R and AL ranges of UCD 18.0.0 DerivedBidiClass.txt. They also catch the strong
// right-to-left characters whose Script is Common (U+0605, U+06DD, ...), and neutral and unassigned code points.
export const RTL_RANGES = '\\u{590}-\\u{8FF}\\u{FB1D}-\\u{FDFF}\\u{FE70}-\\u{FEFF}\\u{10800}-\\u{10FFF}\\u{1E800}-\\u{1EFFF}';

const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
const ARITY: Readonly<Record<string, number>> = { M: 2, L: 2, C: 6, Z: 0 };

/**
 * `d` as commands and their numbers, the one path reading `paginate` and the writers share. RangeError unless `d` is
 * empty or starts with `M` and holds only `M`, `L`, `C`, `Z`, each with whole sets of numbers.
 */
export function pathCommands(d: string): [string, number[]][] {
  const out: [string, number[]][] = [];
  const bad = () => new RangeError(`path d must hold only M, L, C, Z and their numbers, starting with M: ${d}`);
  const rest = d.replace(/([MLCZ])([^MLCZ]*)/g, (_, c: string, body: string) => {
    const args = (body.match(NUMBER) ?? []).map(Number);
    if (/[^\s,]/.test(body.replace(NUMBER, '')) || (ARITY[c] ? !args.length || args.length % ARITY[c]! : args.length)) throw bad();
    out.push([c, args]);
    return '';
  });
  if (/\S/.test(rest) || (out.length && out[0]![0] !== 'M')) throw bad();
  return out;
}

/**
 * The arrow head both writers draw at the end of a path, as the screen markers do: a triangle 3.5 stroke widths long
 * and 4 wide, tip first, the tip on the last point (the subpath start after `Z`), pointing from the last earlier point that
 * differs from it (for a curve, its control points). Null when no point differs.
 */
export function arrowHead(commands: readonly [string, number[]][], width: number): [number, number][] | null {
  const points: [number, number][] = [];
  let start: [number, number] = [0, 0];
  for (const [c, args] of commands) {
    if (c === 'Z') points.push(start);
    for (let i = 0; i < args.length; i += 2) points.push([args[i]!, args[i + 1]!]);
    if (c === 'M') start = [args[0]!, args[1]!];
  }
  const [tx, ty] = points.at(-1) ?? [0, 0];
  for (let i = points.length - 2; i >= 0; i--) {
    const len = Math.hypot(tx - points[i]![0], ty - points[i]![1]);
    if (!len) continue;
    const [ux, uy] = [(tx - points[i]![0]) / len, (ty - points[i]![1]) / len];
    const [bx, by] = [tx - ux * 3.5 * width, ty - uy * 3.5 * width];
    return [[tx, ty], [bx - uy * 2 * width, by + ux * 2 * width], [bx + uy * 2 * width, by - ux * 2 * width]];
  }
  return null;
}

/**
 * Stroke and opacity as both writers draw them: a stroke only with a `stroke` colour and a width above 0 (default 1),
 * else `width` 0; a dash only when no length is negative and one is above 0; opacity clamped to 0..1.
 */
export function strokeStyle(item: { readonly stroke?: string; readonly strokeWidth?: number; readonly dash?: readonly number[]; readonly opacity?: number }): {
  width: number;
  dash: readonly number[] | undefined;
  opacity: number | undefined;
} {
  const width = item.strokeWidth ?? 1;
  return {
    width: item.stroke !== undefined && width > 0 ? width : 0,
    dash: item.dash?.every((d) => d >= 0) && item.dash.some((d) => d > 0) ? item.dash : undefined,
    opacity: item.opacity === undefined ? undefined : Math.min(Math.max(item.opacity, 0), 1),
  };
}

// Limit: only the stripe form the theme writes; any other pattern stays a flat fill in the scene.
const STRIPES = /^repeating-linear-gradient\(\s*(-?[\d.]+)deg\s*,\s*(#[\da-f]{6}(?:[\da-f]{2})?)\s+0(?:px)?\s+([\d.]+)px\s*,\s*transparent\s+[\d.]+px\s+([\d.]+)px\s*\)$/i;
const at2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * The stripes CSS paints for `css` when it is `repeating-linear-gradient(<angle>deg, #rrggbb[aa] 0 <width>px,
 * transparent <width>px <period>px)`, the form a theme writes for a pattern such as `--fs-time-nonworking-pattern` or
 * `--fs-status-pattern`, whose stripes are translucent; the alpha becomes the stroke's opacity. As a function
 * of the box they fill: a clip of the box holding them, along a line through the box centre at `angle` (0 up, 90
 * right), long enough that the corners reach both ends, a stroke `width` wide from each `period` from its start.
 * Undefined for any other value, which a scene leaves as its flat fill.
 */
export function cssStripes(css: string | undefined): ((box: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }) => SceneClip) | undefined {
  const m = css ? STRIPES.exec(css.trim()) : null;
  if (!m || !(+m[3]! > 0) || !(+m[4]! > +m[3]!)) return undefined;
  const [angle, hex, width, period] = [+m[1]!, m[2]!, +m[3]!, +m[4]!];
  const stroke = hex.slice(0, 7);
  const opacity = hex.length === 9 ? parseInt(hex.slice(7), 16) / 255 : undefined;
  const a = (angle * Math.PI) / 180;
  const [ux, uy] = [Math.sin(a), -Math.cos(a)];
  return (box) => {
    const len = Math.abs(box.width * ux) + Math.abs(box.height * uy);
    const reach = box.width + box.height;
    let d = '';
    for (let t = width / 2; t < len + width / 2; t += period) {
      const [cx, cy] = [box.x + box.width / 2 + ux * (t - len / 2), box.y + box.height / 2 + uy * (t - len / 2)];
      d += `M${at2(cx + uy * reach)} ${at2(cy - ux * reach)}L${at2(cx - uy * reach)} ${at2(cy + ux * reach)}`;
    }
    return { kind: 'clip', x: box.x, y: box.y, width: box.width, height: box.height, items: [{ kind: 'path', d, stroke, strokeWidth: width, ...(opacity !== undefined && { opacity }) }] };
  };
}

/** Options every component scene function takes; component options extend it. */
export interface SceneOptions {
  /** Fonts read by `readFont`. Each character takes the first font that has it. */
  readonly fonts: readonly Font[];
  /**
   * Colour and size source: `'screen'` (default) the instance root's computed CSS variables, `'default'` the code
   * defaults, or a function whose `undefined` falls back to the code default.
   */
  readonly theme?: 'screen' | 'default' | ((name: string) => string | undefined);
  /** Scene title. Default the component's accessible name. */
  readonly title?: string;
  /** Only the area visible on screen. */
  readonly visible?: boolean;
}
