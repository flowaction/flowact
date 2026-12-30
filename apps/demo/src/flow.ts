/**
 * The cumulative flow recipes' history rule, shared by chart-flow.ts and the reference page (reference.ts). A service's
 * history leaves out the creation of a record, so each record's changes of `field` start with a change at its
 * creation, without `before` since it did not exist before, to the value it was created with: the value its first
 * change starts from (that change's `before`, or its `after` when it has none), else the value it holds now. Changes of
 * other fields are dropped. The result is grouped by record; callers sort it by `at`.
 */
import type { FieldChange, Id } from '@flowact/data';
import type { Instant } from '@flowact/recurrence';

export interface Created<R> {
  id(r: R): Id;
  /** When the record was made. */
  created(r: R): Instant;
  /** Its value of `field` now. */
  value(r: R): unknown;
}

export function fromCreation<R>(records: readonly R[], field: string, of: Created<R>, history: readonly FieldChange[]): FieldChange[] {
  const own = new Map<Id, FieldChange[]>();
  for (const c of history) {
    if (c.field !== field) continue;
    const list = own.get(c.id);
    if (list) list.push(c);
    else own.set(c.id, [c]);
  }
  return records.flatMap((r) => {
    const changes = own.get(of.id(r)) ?? [];
    const first = changes[0];
    const start = first === undefined ? of.value(r) : 'before' in first ? first.before : first.after;
    return [{ id: of.id(r), field, at: of.created(r), after: start }, ...changes];
  });
}
