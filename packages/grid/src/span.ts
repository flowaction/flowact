/** Which columns a record's cells cover (`ColumnDef.colSpan`). DOM-free: the grid, the sheet, the scene, and the first HTML read it. */
import type { Column } from './columns.ts';
import type { Layout } from './grid.ts';

/** The columns the grid adds, which no cell covers. Not imported from grid.ts, which would bring its closures into an output's bundle. */
const TOOL = /^fs-(?:number|select|move|detail)$/;

/**
 * For each of `cols`, the column whose cell stands there: itself, or the one before it that covers it. Null when no
 * cell of the record covers another. A cell ends where its side does (the columns pinned at the start, those before
 * `right`, those pinned at the end), and before the column `tree`, whose branch button has to stay.
 */
export function headsOf<R>(cols: readonly Pick<Column<R>, 'id' | 'colSpan'>[], record: R, left: number, right: number, tree: number): readonly number[] | null {
  let heads: number[] | null = null;
  for (let d = 0; d < cols.length; ) {
    const n = cols[d]!.colSpan?.(record) ?? 1;
    const side = d < left ? left : d < right ? right : cols.length;
    let to = d + 1;
    while (to < d + n && to < side && to !== tree && !TOOL.test(cols[to]!.id)) to++;
    if (to > d + 1) (heads ??= cols.map((_, k) => k)).fill(d, d, to);
    d = to;
  }
  return heads;
}

/** The last column the cell of column `d` covers. */
export function endOf(heads: readonly number[] | null | undefined, d: number): number {
  let to = d;
  if (heads) while (heads[to + 1] === heads[d]) to++;
  return to;
}

/** Whether another cell of the record covers the one in column `id`. */
export function coveredIn<R>(lay: Pick<Layout<R>, 'cols' | 'left' | 'right' | 'tree' | 'index'>, record: R, id: string): boolean {
  const d = lay.index.get(id) ?? -1;
  return (headsOf(lay.cols, record, lay.left, lay.right, lay.tree)?.[d] ?? d) !== d;
}
