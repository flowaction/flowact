import type { RowQuery } from '@flowact/data';
import type { GridSource, Layout, RowHeights } from './grid.ts';
import type { GridMessages } from './messages.ts';
import type { PivotBand, PivotView } from './pivot.ts';

/**
 * What `gridScene` reads of a grid and its public API does not give, the values of the moment of the call. By position, since names would cost `createGrid` the bytes of each key. Read from
 * `root` instead: right to left (`dir`), tree (`role`), refused pivot (`hidden`), label (`aria-label`), header rows.
 */
export type GridState<R> = readonly [
  root: HTMLElement,
  layout: Layout<R>,
  source: GridSource<R>,
  rowHeight: number,
  /** The header bands over `layout` columns, one list per band row: a pivot's column levels, or the columns' `headerBands`. */
  bands: readonly (readonly PivotBand[])[],
  pivot: PivotView | null,
  /** A pivot's status note, shown in place of the table while `root` is hidden. Null without a pivot. */
  refusal: HTMLElement | null,
  /** 1 while the summary row shows. */
  foot: number,
  query: RowQuery<R>,
  stale: () => boolean,
  messages: Required<GridMessages>,
  /** Defined in range mode, where the grid holds only the loaded rows. */
  range: unknown,
  locale: string | undefined,
  /** Set while record rows may be taller than `rowHeight`; the scene lays the wrapping columns out again to find each row's height. */
  rowHeights: RowHeights<R> | undefined,
  /** 1 while the summary row stands above the rows. */
  over: number,
  /** The display indexes of the rows on screen. */
  seen: () => readonly number[],
];

/** Registered by `createGrid`. A Grid does not carry its record type, so its records read as unknown. */
export const STATE = new WeakMap<object, () => GridState<unknown>>();
