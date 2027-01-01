/** Where the cards of a cell stand when each is as tall as its content: measured heights, and an estimate for a card not drawn yet. */
import type { Id } from '@flowact/data';
import { itemAt, itemStart, measuredAxis, type Axis, type IndexRange } from '@flowact/virtual';

/** The space above and below a card, in px. */
export const GAP = 8;
/** What a card not measured yet counts as, in px, until the cards say otherwise. */
export const ESTIMATE = 96;
/** Cards this many px outside the part of a cell on the screen are drawn and measured before they are seen. */
const OVERSCAN = 200;

/** Places are px from the first card's top, each card followed by `GAP`. A list of ids is not changed after it is given. */
export interface CardHeights {
  of(id: Id): number;
  /** Where card `index` of the cell starts; the count or more is the end of the last one. */
  start(ids: readonly Id[], index: number): number;
  /** The card at `y`, the first or the last one past the ends. */
  at(ids: readonly Id[], y: number): number;
  /** The cards to draw to fill `from` to `to`. */
  range(ids: readonly Id[], from: number, to: number): IndexRange;
  /** How many cards have their middle at or above `y`. */
  above(ids: readonly Id[], y: number): number;
  /** Takes measured heights. True when a card moved by it. */
  set(sizes: ReadonlyMap<Id, number>): boolean;
  /** Forgets the cards `has` does not know. */
  prune(has: (id: Id) => boolean): void;
}

export function cardHeights(estimate: number): CardHeights {
  const measured = new Map<Id, number>();
  let axes = new WeakMap<readonly Id[], Axis>();
  const of = (id: Id): number => measured.get(id) ?? estimate;
  const axis = (ids: readonly Id[]): Axis => {
    let a = axes.get(ids);
    if (!a) axes.set(ids, (a = measuredAxis(ids.map((id) => of(id) + GAP))));
    return a;
  };
  return {
    of,
    start: (ids, index) => itemStart(axis(ids), Math.min(index, ids.length)),
    at: (ids, y) => itemAt(axis(ids), y),
    range: (ids, from, to) => ({ start: itemAt(axis(ids), from - OVERSCAN), end: ids.length && itemAt(axis(ids), to + OVERSCAN) + 1 }),
    above(ids, y) {
      if (!ids.length) return 0;
      const i = itemAt(axis(ids), y);
      return y >= itemStart(axis(ids), i) + of(ids[i] as Id) / 2 ? i + 1 : i;
    },
    set(sizes) {
      let moved = false;
      for (const [id, h] of sizes) {
        moved ||= of(id) !== h;
        measured.set(id, h);
      }
      if (!moved) return false;
      let sum = 0;
      for (const h of measured.values()) sum += h;
      const mean = Math.round(sum / measured.size);
      // Only when it is far off: a new estimate moves every card not measured yet, and the scrollbar with them.
      if (Math.abs(mean - estimate) > estimate / 4) estimate = mean;
      axes = new WeakMap();
      return true;
    },
    prune(has) {
      for (const id of measured.keys()) if (!has(id)) measured.delete(id);
    },
  };
}
