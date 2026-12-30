import type { Id } from './store.ts';

/** Keys of `R` whose values are `V` (or absent): a field named by its key. */
export type FieldOf<R, V> = { [K in keyof R]-?: R[K] extends V | undefined ? K : never }[keyof R];

/** Reads and writes a value nested in a record, such as a service's status or parent object. `write` returns a copy and leaves `record` as is. */
export interface RecordField<R, V> {
  read(record: R): V | undefined;
  write(record: R, value: V): R;
}

/** A relation from a record to the record `source`. `kind` is the service's relation name, passed through as an opaque string. */
export interface Relation {
  readonly source: Id;
  readonly kind?: string;
}

/** A record's relations, read and written as one list. Relations are shown and edited only; nothing schedules from them. */
export type RelationField<R> = RecordField<R, readonly Relation[]>;
