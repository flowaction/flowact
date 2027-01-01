/** Cells that cover the columns after them (`ColumnDef.colSpan`). */
import type { Id } from '@flowact/data';
import type { Core, Layout } from '../grid.ts';
import { endOf, headsOf } from '../span.ts';

type Heads = readonly number[] | null;

export function cellSpans<R>(core: Core<R>) {
  const { source, pos } = core;
  let made: { readonly of: Layout<R>; readonly any: boolean; readonly heads: WeakMap<object, { readonly heads: Heads }> } | undefined;
  /** The column the last move asked for, where a covering cell took the focus instead. */
  let wish = -1;
  /** Kept by record while the columns stand: a cell is asked several times a draw. */
  const headsFor = (record: unknown): Heads => {
    const { lay } = core;
    if (made?.of !== lay) made = { of: lay, any: lay.cols.some((c) => c.colSpan), heads: new WeakMap() };
    if (!made.any || record === undefined) return null;
    const read = (): Heads => headsOf(lay.cols, record as R, lay.left, lay.right, lay.tree);
    if (record === null || typeof record !== 'object') return read();
    let kept = made.heads.get(record);
    if (!kept) made.heads.set(record, (kept = { heads: read() }));
    return kept.heads;
  };
  const headsAt = (i: number): Heads => {
    const row = core.derived.rows[i];
    return row?.kind === 'record' ? headsFor(source.get(row.id)) : null;
  };
  /** The display column of the cell that stands in column `d` of row `i`. */
  const head = (i: number, d: number): number => headsAt(i)?.[d] ?? d;
  const end = (i: number, d: number): number => endOf(headsAt(i), d);
  return {
    head, end,
    heads: headsFor,
    covered(id: Id, col: string): boolean {
      const d = pos.col(col);
      return (headsFor(source.get(id))?.[d] ?? d) !== d;
    },
    /** `want` with each covered column replaced by the one that covers it. */
    want(want: number[], record: R): number[] {
      const heads = headsFor(record);
      return heads ? [...new Set(want.map((d) => heads[d]!))].sort((a, b) => a - b) : want;
    },
    /** Written every draw: a recycled cell may have covered others. */
    draw(c: HTMLElement, d: number, record: R): void {
      const heads = headsFor(record);
      if (!made!.any) return;
      const { lay } = core;
      const to = endOf(heads, d);
      let width = 0;
      for (let k = d; k <= to; k++) width += lay.widths[k] as number;
      c.style.width = `${width}px`;
      if (d >= lay.right) c.style.insetInlineEnd = `${lay.stick[to]}px`;
      if (to > d) c.setAttribute('aria-colspan', String(to - d + 1));
      else c.removeAttribute('aria-colspan');
    },
    /** Whether column `d` has a cell in both rows, over the same columns. */
    alike: (a: number, b: number, d: number): boolean => head(a, d) === d && head(b, d) === d && end(a, d) === end(b, d),
    /** Where the focus goes for a move to column `d`. */
    take(i: number, d: number): number {
      wish = d;
      return head(i, d);
    },
    /** The column a key starts from: past the whole cell to the right, and up or down in the column the user came in. */
    from(key: string, i: number, d: number): number {
      if (key === 'ArrowRight') return end(i, d);
      return key !== 'ArrowLeft' && head(i, wish) === d ? wish : d;
    },
  };
}
