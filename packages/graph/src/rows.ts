import type { Id } from '@flowact/data';
import type { EdgeId, Point } from './contract.ts';
import { selfLoop } from './layered.ts';
import { apart, bundle, STUB, type EdgePath, type LayoutEdge, type NodeBox } from './layout.ts';

/**
 * Right-angled paths for a layout of rows, where each of `rows` (a node's box, or the part of it no path may cross)
 * has a band of y to itself and the bands are apart. An edge leaves its source row's box out of the middle of its
 * right side and goes `margin` right; where the rows between its two ends leave that x free (with `margin` to spare)
 * it runs along to the target row and, if it can, into the middle of the target's left side; else it turns across in
 * the free space between the target's row and the row next to it on the source's side and runs into the middle of
 * the target's near side. So no path crosses a row's box. Ends of different kinds on one side then get points apart
 * (`apart`), and lines not alike keep off each other (`bundle`), inside or outside each of `walls`, the boxes of
 * containers whose header is the row of the same id.
 */
export function rowPaths(rows: ReadonlyMap<Id, NodeBox>, edges: readonly LayoutEdge[], margin: number, walls: ReadonlyMap<Id, NodeBox> = new Map()): Map<EdgeId, EdgePath> {
  const order = [...rows].sort(([, a], [, b]) => a.y - b.y);
  const at = new Map(order.map(([id], i) => [id, i]));
  const band = order.map(([, b]) => b);
  const out = new Map<EdgeId, EdgePath>();
  for (const e of edges) {
    const i = at.get(e.source)!, j = at.get(e.target)!, a = band[i]!, b = band[j]!;
    if (i === j) {
      out.set(e.id, { points: selfLoop(a, false, 2 * margin), reversed: false });
      continue;
    }
    const [lo, hi] = i < j ? [i, j] : [j, i];
    let x = a.x + a.width + margin;
    // Limit: each pass scans the rows between the ends, so a path is O(rows between x passes); an interval index
    // over the rows if row counts grow past a few thousand.
    for (let moved = true; moved; ) {
      moved = false;
      for (let k = lo + 1; k < hi; k++) {
        const r = band[k]!;
        if (x > r.x - margin && x < r.x + r.width + margin) { x = r.x + r.width + margin; moved = true; }
      }
    }
    const ya = a.y + a.height / 2, yb = b.y + b.height / 2;
    const start: Point = { x: a.x + a.width, y: ya };
    if (x + STUB <= b.x) {
      out.set(e.id, { points: [start, { x, y: ya }, { x, y: yb }, { x: b.x, y: yb }], reversed: false });
      continue;
    }
    // Between the target's row and the next row toward the source.
    const down = j > i, next = band[down ? j - 1 : j + 1]!;
    const room = down ? b.y - next.y - next.height : next.y - b.y - b.height, stub = Math.max(room / 2, Math.min(STUB, (2 * room) / 3));
    const y = down ? b.y - stub : b.y + b.height + stub;
    const mid = b.x + b.width / 2;
    out.set(e.id, { points: [start, { x, y: ya }, { x, y }, { x: mid, y }, { x: mid, y: down ? b.y : b.y + b.height }], reversed: false });
  }
  apart(rows, edges, out);
  bundle(new Map([...rows, ...walls]), edges, out, new Map([...walls.keys()].map((id) => [id, rows.get(id)!])));
  return out;
}
