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
    if (row.kind === 'group') {
      shut(row.depth, i);
      outer[i] = open.at(-1) ?? -1;
      open.push(i);
    } else if (row.group === null) shut(0, i);
    own[i] = open.at(-1) ?? -1;
  });
  shut(0, rows.length);
  return { own, outer, end };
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
