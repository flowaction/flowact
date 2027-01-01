import type { LinkType, Predecessor } from '@flowact/scheduling';
import type { BarSide } from './drag.ts';
import type { Link } from './links.ts';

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

/** Why a link from `source` to `target` cannot be made, `path` being the circle it would close, or null. */
export function linkProblem<I>(source: I, target: I, type: LinkType, preds: readonly Predecessor[], after: (id: I) => Iterable<I>): { readonly kind: 'self' | 'duplicate' } | { readonly kind: 'cycle'; readonly path: readonly I[] } | null {
  if (source === target) return { kind: 'self' };
  // Only a second link of the same type between the same two is a duplicate; one of another type is allowed.
  if (preds.some((p) => p.source === source && (p.type ?? 'FS') === type)) return { kind: 'duplicate' };
  const path = findPath(after, target, source);
  return path && { kind: 'cycle', path };
}

/** The chosen links `was` as they are in `links` now, after an edit that took one away or moved it in its list. */
export function followLinks<L extends Link<string, unknown>>(was: ReadonlyMap<string, L>, into: (target: L['target']) => readonly L[] | undefined): Map<string, L> {
  const next = new Map<string, L>();
  for (const { id, source, target, type } of was.values()) {
    const alike = into(target)?.filter((p) => p.source === source && p.type === type);
    // Two links can differ in their lag alone, so the one still in its place comes first.
    const l = alike?.find((p) => p.id === id) ?? alike?.[0];
    if (l) next.set(l.id, l);
  }
  return next;
}

/** The link the K key goes to from the chosen one: the next of `ring`, or with `back` the one before it. */
export function nextLink<L extends Link<string, unknown>>(ring: readonly L[], chosen: ReadonlyMap<string, L>, back: boolean): L | undefined {
  const at = ring.findIndex((l) => chosen.has(l.id));
  return ring[at < 0 ? (back ? ring.length - 1 : 0) : (at + (back ? ring.length - 1 : 1)) % ring.length];
}
