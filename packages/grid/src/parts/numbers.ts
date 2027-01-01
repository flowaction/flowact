/** The column that numbers the rows (`GridOptions.rowNumbers`). */
import type { Id, Row } from '@flowact/data';
import { adoptStyle } from '../adopt-style.ts';
import { setText, type Core } from '../grid.ts';

const STYLE = `
.fs-grid-cell[data-row-number]{color:var(--fs-grid-muted,var(--fs-muted-fg,#6b6b73))}
`;

/** The number of each row among `rows`, from 1: group rows have none and take none. */
export function numbersOf(rows: readonly (Row | undefined)[]): (i: number) => number {
  const at: number[] = [];
  let n = 0;
  // By index: a row of a server that has not arrived is a hole, which counts as the record it most likely is.
  for (let i = 0; i < rows.length; i++) at.push(rows[i]?.kind === 'group' ? n : ++n);
  return (i) => at[i] as number;
}

export function rowNumbers<R>(core: Core<R>) {
  adoptStyle(core.container, STYLE);
  let counted: { readonly of: unknown; readonly at: (i: number) => number } | undefined;
  /** The number of row `w` of every page. */
  const at = (w: number): number => {
    // Without groups every row is a record, and a server may have a million of them.
    if (!core.state.group?.length && !core.groupBy?.length) return w + 1;
    if (counted?.of !== core.whole) counted = { of: core.whole, at: numbersOf(core.whole.rows) };
    return counted.at(w);
  };
  return {
    draw(c: HTMLElement, i: number): void {
      c.dataset.rowNumber = '';
      setText(c, String(at(core.toWhole(i))));
    },
    of: (id: Id): string => String(at(core.whole.indexOf(id))),
  };
}
