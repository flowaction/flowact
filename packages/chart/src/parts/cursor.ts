export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The points the keyboard cursor moves through, one row a point in drawing order. */
export interface CursorPoints {
  readonly length: number;
  /** What moving to point `i` announces. */
  say(i: number): string;
  /** Point `i`'s place in data order, which keeps the cursor on its point across a redraw; without it the cursor keeps its row. */
  key?(i: number): number;
  /**
   * Points in columns of `rows`, such as a calendar's weeks: ArrowLeft and ArrowRight move a column, ArrowUp and
   * ArrowDown a row inside it, and `first` is the first point's row. Without it ArrowLeft and ArrowRight move one point.
   */
  readonly column?: { readonly rows: number; readonly first: number };
}

/** The key an arrow key stands for in `ltr`: arrows follow the visible direction. */
export const visibleKey = (key: string, rtl: boolean): string => (rtl && key === 'ArrowLeft' ? 'ArrowRight' : rtl && key === 'ArrowRight' ? 'ArrowLeft' : key);

/** What each key moves the keyboard cursor by, in points: along the axis, or a column of `column.rows` points and a point. */
function moveBy(key: string, column?: { readonly rows: number }): number | undefined {
  const keys: Readonly<Record<string, number>> = column
    ? { ArrowLeft: -column.rows, ArrowRight: column.rows, ArrowUp: -1, ArrowDown: 1, Home: -Infinity, End: Infinity }
    : { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity };
  return keys[key];
}

/**
 * The point the cursor at `from` moves to on `e`, or undefined for a key that does not move it. From no point, a step
 * forward goes to the first point and a step back to the last. At an edge, or past the end of a column, it stays.
 */
export function moveCursor(e: KeyboardEvent, rtl: boolean, points: CursorPoints, from: number | null): number | undefined {
  const step = points.length === 0 || e.altKey || e.ctrlKey || e.metaKey ? undefined : moveBy(visibleKey(e.key, rtl), points.column);
  if (step === undefined) return undefined;
  const to = step === -Infinity ? 0 : step === Infinity ? points.length - 1 : from === null ? (step > 0 ? 0 : points.length - 1) : from + step;
  const week = (i: number): number => Math.floor((points.column!.first + i) / points.column!.rows);
  return to >= 0 && to < points.length && !(points.column && Math.abs(step) === 1 && from !== null && week(to) !== week(from)) ? to : from!;
}

/** The cursor at `cursor` of `before` on `now`: the first point at or after its key, else the last; null without points. */
export function keepCursor(cursor: number, before: CursorPoints, now: CursorPoints): number | null {
  const was = before.key?.(cursor);
  const at = was === undefined || !now.key ? cursor : Array.from({ length: now.length }, (_, i) => i).find((i) => now.key!(i) >= was) ?? now.length - 1;
  return now.length === 0 ? null : Math.min(at, now.length - 1);
}

/** The live region that announces where the cursor is. */
export function liveRegion(doc: Document): HTMLDivElement {
  const live = doc.createElement('div');
  live.className = 'fs-chart-live';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  return live;
}

/** Sets `rect` to `box` at the svg's precision and adds it to `svg` if it is not there, or removes it without a box. */
export function placeBox(svg: SVGSVGElement, rect: SVGElement, box: Box | undefined): void {
  if (!box) return rect.remove();
  for (const [k, v] of Object.entries(box)) rect.setAttribute(k, String(Math.round(v * 100) / 100));
  if (!rect.isConnected) svg.append(rect);
}
