// Where the cards of a TileLayout stand, without a page: repairing a saved layout, and moving or sizing one card.
// The cards are an order, top to bottom, and each rests on those before it in its columns. So gaps close upward, no two
// cards meet, and the same order always gives the same places.

/** Where a card stands: `x` and `width` in columns, `y` and `height` in rows, `x` and `y` from 0. `x` counts from the right in right-to-left text. */
export interface TilePlace {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface TileItem {
  /** Unique in the layout. */
  readonly id: string;
  /** The title of the card, and its name in what is read out. */
  readonly label: string;
  /** Stays where it is, and the others go around it. */
  readonly fixed?: boolean;
  /** In columns. 1 unless said. */
  readonly minWidth?: number;
  /** In rows. 1 unless said. */
  readonly minHeight?: number;
}
export interface TileGrid {
  readonly items: readonly TileItem[];
  readonly columns: number;
}
export type TileStep = 'left' | 'right' | 'up' | 'down' | 'wider' | 'narrower' | 'taller' | 'shorter';

/** A row or a height past this is a broken number, not a dashboard. */
const MOST_ROWS = 1000;
/** The height of a card nobody gave a place. Its width is a third of the columns. */
const NEW_HEIGHT = 4;

const between = (low: number, value: number, high: number): number => Math.max(low, Math.min(value, high));
/** A whole number from whatever was saved, or `or` when it is none. */
const whole = (value: unknown, or: number): number => {
  const number = typeof value === 'number' || typeof value === 'string' ? Math.round(Number(value)) : NaN;
  return Number.isNaN(number) ? or : number;
};
const columnsOf = (grid: TileGrid): number => Math.max(1, whole(grid.columns, 12));
const least = (item: TileItem | undefined, columns: number) => ({ width: between(1, whole(item?.minWidth, 1), columns), height: between(1, whole(item?.minHeight, 1), MOST_ROWS) });

const inReadingOrder = (a: TilePlace, b: TilePlace): number => a.y - b.y || a.x - b.x;
const bottom = (place: TilePlace): number => place.y + place.height;
const sharesColumn = (a: TilePlace, b: TilePlace): boolean => a.x < b.x + b.width && b.x < a.x + a.width;
/** Under the lowest of the ones in its columns. */
const under = (place: TilePlace, others: readonly TilePlace[]): number => others.reduce((y, other) => (sharesColumn(place, other) ? Math.max(y, bottom(other)) : y), 0);
/** `place`, down as far as it takes to miss every one of `others`. */
function clearOf(place: TilePlace, others: readonly TilePlace[]): TilePlace {
  let { y } = place;
  for (;;) {
    const hit = others.find((other) => sharesColumn(place, other) && other.y < y + place.height && y < bottom(other));
    if (!hit) return { ...place, y };
    y = bottom(hit);
  }
}

/** Every card on the ones before it. The fixed ones keep their row. Gives reading order. */
function rest(order: readonly TilePlace[], items: readonly TileItem[]): TilePlace[] {
  const still = new Set(items.filter((item) => item.fixed).map((item) => item.id));
  const fixed: TilePlace[] = [];
  for (const place of order) if (still.has(place.id)) fixed.push(clearOf(place, fixed));
  const placed: TilePlace[] = [];
  for (const place of order) placed.push(fixed.find((one) => one.id === place.id) ?? clearOf({ ...place, y: under(place, placed) }, fixed));
  return placed.sort(inReadingOrder);
}

/**
 * The layout that shows `saved`, whatever that is: one place for each item, whole numbers, inside the columns, no two in
 * one spot. What is saved for a card that is not there is left out, and a card without a place goes where it ends up highest.
 */
export function placeTiles(grid: TileGrid, saved: unknown): TilePlace[] {
  const columns = columnsOf(grid);
  const known = new Map<unknown, Partial<Record<keyof TilePlace, unknown>>>();
  for (const one of Array.isArray(saved) ? saved : []) if (one && typeof one === 'object' && !known.has(one.id)) known.set(one.id, one);
  const found: TilePlace[] = [];
  const lost: TilePlace[] = [];
  for (const item of grid.items) {
    const own = known.get(item.id);
    const min = least(item, columns);
    const width = between(min.width, whole(own?.width, Math.round(columns / 3)), columns);
    const height = between(min.height, whole(own?.height, NEW_HEIGHT), MOST_ROWS);
    (own ? found : lost).push({ id: item.id, x: between(0, whole(own?.x, 0), columns - width), y: between(0, whole(own?.y, MOST_ROWS), MOST_ROWS), width, height });
  }
  let layout = rest(found.sort(inReadingOrder), grid.items);
  for (const place of lost) {
    let best = { ...place, y: Infinity };
    for (let x = 0; x <= columns - place.width; x++) {
      const y = under({ ...place, x }, layout);
      if (y < best.y) best = { ...place, x, y };
    }
    layout = rest([...layout, best], grid.items);
  }
  return layout;
}

/**
 * `from` with one card where `want` says, or as near as the columns and the smallest size allow. Another card of its
 * columns stays above it once the edge the card moves with has passed the middle of that one. With `sizing` the card
 * keeps its start corner, and a width too large is cut.
 */
export function moveTile(grid: TileGrid, from: readonly TilePlace[], want: TilePlace, sizing = false): TilePlace[] {
  const start = from.find((place) => place.id === want.id);
  const item = grid.items.find((one) => one.id === want.id);
  if (!start || item?.fixed) return [...from];
  const columns = columnsOf(grid);
  const min = least(item, columns);
  const width = between(min.width, want.width, sizing ? columns - want.x : columns);
  const place = { id: want.id, x: between(0, want.x, columns - width), y: Math.max(0, want.y), width, height: between(min.height, want.height, MOST_ROWS) };
  const edge = place.y > start.y ? place.y + start.height : place.y;
  const others = from.filter((one) => one.id !== want.id);
  const above = (one: TilePlace): boolean => one.y + one.height / 2 < edge;
  return rest([...others.filter(above), place, ...others.filter((one) => !above(one))], grid.items);
}

/**
 * One step of the card in `want`, which stands as `shown` says now: a column to the side, a column or a row of size, or
 * the next row up or down where it can rest. Undefined when there is none.
 */
export function stepTile(grid: TileGrid, from: readonly TilePlace[], shown: readonly TilePlace[], want: TilePlace, step: TileStep): { want: TilePlace; layout: TilePlace[] } | undefined {
  const now = shown.find((place) => place.id === want.id);
  if (!now) return undefined;
  const attempt = (change: Partial<TilePlace>, sizing = false) => {
    const next = { ...want, x: now.x, width: now.width, height: now.height, ...change };
    const layout = moveTile(grid, from, next, sizing);
    return { want: next, layout, at: layout.find((place) => place.id === want.id) as TilePlace };
  };
  if (step === 'up' || step === 'down') {
    const [by, end] = step === 'up' ? [-1, -1] : [1, Math.max(...from.map(bottom)) + 1];
    for (let y = now.y + by; y !== end && (end - y) * by > 0; y += by) {
      const { at, ...next } = attempt({ y });
      if ((at.y - now.y) * by > 0) return next;
    }
    return undefined;
  }
  const { at, ...next } =
    step === 'left' || step === 'right' ? attempt({ x: now.x + (step === 'left' ? -1 : 1) }) : step === 'wider' || step === 'narrower' ? attempt({ width: now.width + (step === 'wider' ? 1 : -1) }, true) : attempt({ height: now.height + (step === 'taller' ? 1 : -1) }, true);
  return at.x === now.x && at.width === now.width && at.height === now.height ? undefined : next;
}

/** Whether two layouts have the same cards in the same places. */
export const sameTiles = (a: readonly TilePlace[], b: readonly TilePlace[]): boolean =>
  a.length === b.length && a.every((place, at) => (['id', 'x', 'y', 'width', 'height'] as const).every((key) => place[key] === b[at]?.[key]));
