import type { LinkType } from '@flowact/scheduling';
import type { BarSide } from './drag.ts';

const TYPES: readonly LinkType[] = ['FS', 'SS', 'FF', 'SF'];
const side = (c: string | undefined): BarSide => (c === 'S' ? 'start' : 'end');

/** The type of a link from side `from` of its source to side `to` of its target. */
export const linkType = (from: BarSide, to: BarSide): LinkType => `${from === 'start' ? 'S' : 'F'}${to === 'start' ? 'S' : 'F'}`;

/** The two sides the arrow keys go to from a link of `type`: the next type, or the one before it. */
export function linkEnds(type: LinkType, by: 1 | -1): readonly [from: BarSide, to: BarSide] {
  const next = TYPES[(TYPES.indexOf(type) + by + TYPES.length) % TYPES.length]!;
  return [side(next[0]), side(next[1])];
}

/** A path `from` ... `to` along `next`, or null. Adding the link `to -> from` would close it into a cycle. */
export function findPath<I>(next: (id: I) => Iterable<I>, from: I, to: I): I[] | null {
  const back = new Map<I, I | null>([[from, null]]);
  const queue = [from];
  for (let k = 0; k < queue.length; k++) {
    const id = queue[k]!;
    if (id === to) {
      const path: I[] = [];
      for (let at: I | null = id; at !== null; at = back.get(at)!) path.push(at);
      return path.reverse();
    }
    for (const n of next(id)) {
      if (back.has(n)) continue;
      back.set(n, id);
      queue.push(n);
    }
  }
  return null;
}
