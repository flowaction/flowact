import type { Id } from '@flowact/data';
import type { Size } from '../contract.ts';

/**
 * A node's size where its record has none, zoom 1 CSS px. A side that is `'auto'` is as large as what the node holds,
 * no smaller than `minNodeSize` and no larger than `maxNodeSize`.
 */
export interface NodeSize {
  readonly width: number | 'auto';
  readonly height: number | 'auto';
}

/** The sizes of nodes with an `'auto'` side: measured ones, and an estimate for a node not drawn yet. */
export interface NodeSizes {
  of(id: Id): Size;
  /** Takes measured sizes. True when a node changed by it. */
  set(next: ReadonlyMap<Id, Size>): boolean;
  /** Forgets the nodes `has` does not know. */
  prune(has: (id: Id) => boolean): void;
}

export function nodeSizes(estimate: Size): NodeSizes {
  const measured = new Map<Id, Size>();
  const of = (id: Id): Size => measured.get(id) ?? estimate;
  /** The mean of the measured nodes, when the estimate is far off: a new one moves every node not measured yet. */
  const near = (side: 'width' | 'height'): number => {
    let sum = 0;
    for (const s of measured.values()) sum += s[side];
    const mean = Math.round(sum / measured.size);
    return Math.abs(mean - estimate[side]) > estimate[side] / 4 ? mean : estimate[side];
  };
  return {
    of,
    set(next) {
      let moved = false;
      for (const [id, s] of next) {
        const was = of(id);
        moved ||= was.width !== s.width || was.height !== s.height;
        measured.set(id, s);
      }
      if (moved) estimate = { width: near('width'), height: near('height') };
      return moved;
    },
    prune(has) {
      for (const id of measured.keys()) if (!has(id)) measured.delete(id);
    },
  };
}
