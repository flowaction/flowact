import type { Connection, DerivedRows, Id, RowQuery, ServerQuery } from '@flowact/data';
import type { Calculate } from './calculated.ts';
import type { ColumnState } from './columns.ts';
import type { FormatPart } from './format-rules.ts';
import type { GridOptions, GridSource, Layout, RowHeights } from './grid.ts';
import { DEFAULT_MESSAGES, type GridMessages } from './messages.ts';
import type { GridPage } from './rows.ts';
import type { Sheet } from '@flowact/export';
import type { SheetFormat, SheetView } from './sheet.ts';
import type { GridPivot, PivotBand, pivotPlan, PivotView } from './pivot.ts';

/** What a user made of a grid, as plain data: `JSON.stringify` it, and give it to a new grid as `view`. */
export interface GridView {
  /** For a later release that changes this shape. */
  readonly version: 1;
  /** Column layout, sort, filters, and group levels. */
  readonly state: ColumnState;
  /** Keys of the folded groups (`Row.key`), or of the open ones in `expandedGroups` where groups start closed. */
  readonly collapsedGroups?: readonly string[];
  readonly expandedGroups?: readonly string[];
  /** Ids of the folded records of a tree or lines of a pivot, or of the open records in `expanded`. */
  readonly collapsed?: readonly Id[];
  readonly expanded?: readonly Id[];
  readonly pivot?: GridPivot;
  /** Records whose detail is open. */
  readonly openDetails?: readonly Id[];
  readonly page?: GridPage;
}

const FOLDS = ['collapsedGroups', 'expandedGroups', 'collapsed', 'expanded'] as const;
type Folds = Partial<Record<(typeof FOLDS)[number], ReadonlySet<never>>>;

export function viewOf<R>(state: ColumnState, query: RowQuery<R>, pivot: GridPivot | undefined): GridView {
  return { version: 1, state, ...Object.fromEntries(FOLDS.flatMap((k) => (query[k] ? [[k, [...query[k]]]] : []))), ...(pivot && { pivot }) };
}

/** The view's folded and open rows as a query holds them, each absent where the view has none. */
export const foldsOf = (view: GridView): Folds =>
  Object.fromEntries(FOLDS.map((k) => [k, Array.isArray(view[k]) ? new Set<Id>(view[k]) : undefined])) as Folds;

/** The view's pivot, or undefined when it does not fit the columns: a saved one may name a column that is gone. */
export function pivotOf<R>(view: GridView, options: GridOptions<R>): GridPivot | undefined {
  const engine = options.pivotEngine as unknown as typeof pivotPlan | undefined;
  if (!view.pivot || !engine) return view.pivot;
  const at = { zone: options.zone ?? 'UTC', msgs: DEFAULT_MESSAGES };
  try {
    const calculation = (options.calculatedColumns as unknown as Calculate | undefined)?.(options.columns, view.state?.calculated, at);
    engine(view.pivot, calculation?.defs ?? options.columns, { ...at, text: options, loc: undefined, calculation });
    return view.pivot;
  } catch {
    return undefined;
  }
}

/**
 * What `gridScene` and `gridSheet` read of a grid and its public API does not give, the values of the moment of the call. By position, since names would cost `createGrid` the bytes of each key. Read from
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
  /** The rows of every page. */
  whole: DerivedRows,
  /** What `gridSheet` writes: a pivot's own sheet, or the rows and columns to write. Throws in range mode, unless the caller has `all` the rows. */
  sheet: (format: SheetFormat, all?: boolean) => Sheet | SheetView<R>,
  /** The number `rowNumbers` gives a record. */
  number: ((id: Id) => string) | undefined,
  /** In range mode, the server and the query whose rows show. */
  server: { readonly connection: Connection<R>; readonly query: ServerQuery } | null | undefined,
  formats: FormatPart<R> | undefined,
];

/** Registered by `createGrid`. A Grid does not carry its record type, so its records read as unknown. */
export const STATE = new WeakMap<object, () => GridState<unknown>>();
