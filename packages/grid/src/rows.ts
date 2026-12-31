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
