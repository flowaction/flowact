import { deriveRows, type Id, type RowSource, type Store } from '@flowact/data';
import type { ColumnDef } from '@flowact/grid';
import { readField } from '@flowact/scheduling';
import { DEFAULT_MESSAGES } from './messages.ts';
import type { GanttFields } from './tasks.ts';

/**
 * Each record's WBS code: its place among its siblings, counted from 1, at each level from its root, joined by
 * `.`. Siblings go in store order, over the tree the task grid shows unfiltered (a missing parent or a parent cycle
 * makes a root), so sorting, filtering, collapsing and grouping change no code. Never stored.
 * Look a task up by its code by inverting the map.
 */
export function wbsCodes<R>(source: RowSource<R>, fields: Pick<GanttFields<R>, 'parent'>): Map<Id, string> {
  const { parent } = fields;
  const rows = deriveRows(source, parent === undefined ? {} : { parent: (r) => readField<R, Id>(r, parent) });
  const out = new Map<Id, string>();
  const path: number[] = [];
  for (const row of rows.rows) {
    if (row.kind !== 'record') continue;
    path.length = row.level + 1;
    path[row.level] = (path[row.level] ?? 0) + 1;
    out.set(row.id, path.join('.'));
  }
  return out;
}

/**
 * A read-only grid column of `wbsCodes`, read again once per store version, so an insert, move or delete renumbers the
 * later siblings and their subtrees on the next paint. Sorting by it gives store order (`1.10` after `1.9`).
 */
export function wbsColumn<R>(store: Store<R>, fields: Pick<GanttFields<R>, 'parent'>, options: { readonly header?: string } = {}): ColumnDef<R> {
  if (typeof options !== 'object') throw new TypeError('wbsColumn takes its header in options: { header }');
  let version = -1;
  let codes = new Map<R, string>();
  return {
    id: 'wbs',
    header: options.header ?? DEFAULT_MESSAGES.wbsColumn,
    width: 84,
    value(r) {
      if (store.version !== version) {
        version = store.version;
        codes = new Map();
        for (const [id, code] of wbsCodes(store, fields)) codes.set(store.get(id)!, code);
      }
      return codes.get(r) ?? null;
    },
  };
}
