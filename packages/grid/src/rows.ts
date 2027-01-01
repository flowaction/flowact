/**
 * The rows the grid lays out, made from the derived ones. `derived.rows` stays the one list every index in the grid
 * counts in: rows pinned at the top, the rows that scroll, rows pinned at the bottom.
 */
import type { DerivedRows, Id, Row } from '@flowact/data';

export interface PinnedRows {
  /** Records shown above the rows that scroll, in this order. */
  readonly top?: readonly Id[] | undefined;
  /** Records shown below them. */
  readonly bottom?: readonly Id[] | undefined;
  /** Where the summary row stands. Default `'bottom'`. */
  readonly totals?: 'top' | 'bottom' | undefined;
}

/** Where a group shows its aggregates under their columns (`GridOptions.groupTotals`). */
export type GroupTotals = 'header' | 'footer' | 'both';

/** The page to show, counted from 1, and how many rows a page has. */
export interface GridPage {
  readonly page: number;
  readonly size: number;
}

export interface GridPageInfo extends GridPage {
  readonly pages: number;
  /**
   * Rows over all pages, in the rows a page counts: records, or outermost groups and tree roots. Until a server says
   * how many it has, the rows received and one block more, so there is always a next page to go to.
   */
  readonly total: number;
}

/** The rows a page counts, among all rows. */
export interface Tops {
  readonly total: number;
  /** False while a server has not said how many there are. */
  readonly counted: boolean;
  /** Where the k-th one is, or the index after the last row. */
  at(k: number): number;
  /** Which one row `i` is or stands under. */
  of(i: number): number;
}

/** The outermost rows among rows [from, to). */
export function topRows(rows: readonly Row[], from: number, to: number): Tops {
  const at: number[] = [];
  for (let i = from; i < to; i++) {
    const r = rows[i] as Row;
    if (r.kind === 'group' ? r.depth === 0 && !r.footer : r.group === null && r.level === 0) at.push(i);
  }
  return {
    total: at.length,
    counted: true,
    at: (k) => at[k] ?? to,
    of(i) {
      let lo = 0;
      let hi = at.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if ((at[mid] as number) <= i) lo = mid + 1;
        else hi = mid;
      }
      return Math.max(0, lo - 1);
    },
  };
}

type RecordRow = Extract<Row, { kind: 'record' }>;

/** `rows` with the pinned records at the two ends, and how many stand there. A pinned record shows once, whatever the filter or a shut parent hides. */
export interface PlacedRows {
  readonly rows: DerivedRows;
  readonly top: number;
  readonly bottom: number;
}

/** A group row, and the index after the last row of its group. */
export interface GroupSpan {
  readonly row: number;
  readonly end: number;
}

/** Per display row the innermost group row it stands in (a group row: itself), the group around each group, and the index after the last row of each group. -1 outside every group. */
export function groupSpans(rows: readonly Row[]): { readonly own: Int32Array; readonly outer: Int32Array; readonly end: Int32Array } {
  const own = new Int32Array(rows.length).fill(-1);
  const outer = new Int32Array(rows.length).fill(-1);
  const end = new Int32Array(rows.length);
  const open: number[] = [];
  const shut = (depth: number, at: number): void => {
    while (open.length > depth) end[open.pop() as number] = at;
  };
  rows.forEach((row, i) => {
    if (row.kind === 'group' && row.footer) shut(row.depth + 1, i);
    else if (row.kind === 'group') {
      shut(row.depth, i);
      outer[i] = open.at(-1) ?? -1;
      open.push(i);
    } else if (row.group === null) shut(0, i);
    own[i] = open.at(-1) ?? -1;
  });
  shut(0, rows.length);
  return { own, outer, end };
}

/** `d` with a row after the last row of each open group that has records. */
export function withFooters(d: DerivedRows): DerivedRows {
  const rows: Row[] = [];
  const open: Extract<Row, { kind: 'group' }>[] = [];
  const shut = (depth: number): void => {
    while (open.length > depth) {
      const g = open.pop()!;
      if (g.count) rows.push({ ...g, footer: true });
    }
  };
  const at = new Map<Id, number>();
  for (const r of d.rows) {
    if (r.kind === 'group') shut(r.depth);
    else at.set(r.id, rows.length);
    rows.push(r);
    if (r.kind === 'group' && !r.collapsed) open.push(r);
  }
  shut(0);
  return { ...d, rows, indexOf: (id) => at.get(id) ?? -1 };
}

export function placeRows(d: DerivedRows, pins: PinnedRows, exists: (id: Id) => boolean): PlacedRows {
  const seen = new Set<Id>();
  const take = (ids: readonly Id[] = []): RecordRow[] =>
    ids.flatMap((id) => {
      if (seen.has(id) || !exists(id)) return [];
      seen.add(id);
      const row = d.rows[d.indexOf(id)] as RecordRow | undefined;
      return [{ ...(row ?? { kind: 'record', id, context: false, hasChildren: false, expanded: false }), level: 0, group: null } as RecordRow];
    });
  const top = take(pins.top);
  const bottom = take(pins.bottom);
  if (!seen.size) return { rows: d, top: 0, bottom: 0 };
  const rows = [...top, ...d.rows.filter((r) => r.kind !== 'record' || !seen.has(r.id)), ...bottom];
  const at = new Map<Id, number>();
  rows.forEach((r, i) => r.kind === 'record' && at.set(r.id, i));
  return { rows: { ...d, rows, indexOf: (id) => at.get(id) ?? -1 }, top: top.length, bottom: bottom.length };
}
