import type { Box } from '../plot/draw.ts';

/**
 * Boxes for `values`, in their order, that tile `box` with areas proportional to the values: the squarified layout of
 * Bruls, Huizing and van Wijk (2000), written from the paper. Values go in rows along the shorter side of what is
 * left of the box, and a row takes the next value while that does not raise the row's worst aspect ratio. The paper
 * sorts values from largest to smallest first; the caller does. A value that is not above 0 gets an empty box where
 * the layout stands when it comes.
 */
export function squarify(values: readonly number[], box: Box): Box[] {
  const n = values.length;
  const out: Box[] = new Array(n);
  let total = 0;
  for (const v of values) if (v > 0) total += v;
  let { x, y, width, height } = box;
  const scale = total > 0 ? (width * height) / total : 0;
  let left = total;
  let i = 0;
  while (i < n) {
    if (!(values[i]! * scale > 0)) {
      out[i++] = { x, y, width: 0, height: 0 };
      continue;
    }
    const side = Math.min(width, height);
    let [sum, min, max, worst, j] = [0, Infinity, 0, Infinity, i];
    for (; j < n; j++) {
      const a = values[j]! * scale;
      if (!(a > 0)) break;
      const [s, lo, hi] = [sum + a, Math.min(min, a), Math.max(max, a)];
      const ratio = Math.max((side * side * hi) / (s * s), (s * s) / (side * side * lo));
      if (ratio > worst) break;
      [sum, min, max, worst] = [s, lo, hi, ratio];
    }
    left -= sum / scale;
    // The last row takes what is left, so rounding leaves no gap at the far edge.
    const last = left <= total * 1e-12;
    const across = width <= height;
    const thick = last ? (across ? height : width) : sum / side;
    let at = across ? x : y;
    for (let k = i; k < j; k++) {
      const end = across ? x + width : y + height;
      const long = k === j - 1 ? end - at : (values[k]! * scale) / thick;
      out[k] = across ? { x: at, y, width: long, height: thick } : { x, y: at, width: thick, height: long };
      at += long;
    }
    if (across) [y, height] = [y + thick, Math.max(0, height - thick)];
    else [x, width] = [x + thick, Math.max(0, width - thick)];
    i = j;
  }
  return out;
}

/** `b` shrunk by `by` px on each side, never below an empty box at its middle. */
export function inset(b: Box, by: number): Box {
  const [dx, dy] = [Math.min(by, b.width / 2), Math.min(by, b.height / 2)];
  return { x: b.x + dx, y: b.y + dy, width: b.width - 2 * dx, height: b.height - 2 * dy };
}

/** A forest in depth-first preorder. Node `i`'s subtree is nodes `i` to `end[i] - 1`, so its children are `i + 1`, then `end` of each. */
export interface Forest {
  readonly value: Float64Array;
  readonly end: Int32Array;
  readonly depth: Uint16Array;
}

/** The children of node `i`, or the roots for -1. */
export function childrenOf(f: Forest, i: number): number[] {
  const out: number[] = [];
  for (let k = i + 1, stop = i < 0 ? f.end.length : f.end[i]!; k < stop; k = f.end[k]!) out.push(k);
  return out;
}

/**
 * Each node's box, the roots squarified in `area` and each node's children in its box below its `header` px. Nodes of
 * depth `d` keep `padding(d)` px between each other and from their parent's inner edge. Children come in the forest's
 * order, which should be largest first.
 */
export function layoutForest(f: Forest, area: Box, padding: (depth: number) => number, header: (i: number, box: Box) => number): Box[] {
  const boxes: Box[] = new Array(f.end.length);
  const place = (kids: readonly number[], b: Box, pad: number): void =>
    squarify(
      kids.map((k) => f.value[k]!),
      inset(b, pad / 2),
    ).forEach((r, k) => (boxes[kids[k]!] = inset(r, pad / 2)));
  place(childrenOf(f, -1), area, padding(0));
  for (let i = 0; i < f.end.length; i++) {
    if (f.end[i] === i + 1) continue;
    const b = boxes[i]!;
    const h = Math.min(b.height, header(i, b));
    place(childrenOf(f, i), { x: b.x, y: b.y + h, width: b.width, height: b.height - h }, padding(f.depth[i]! + 1));
  }
  return boxes;
}
