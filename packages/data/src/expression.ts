import type { BucketUnit } from './bucket.ts';
import type { FilterSupport } from './provider.ts';
import type { AggregateFn, Scalar } from './rows.ts';

/**
 * What an `Expression` calls. The operators: `add`, `subtract`, `multiply`, `divide`, `negate`, `join` (of texts),
 * `equals`, `notEquals`, `greaterThan`, `lessThan`, `atLeast`, `atMost`. The functions: `if`, `and`, `or`, `not`,
 * `round`, `abs`, `min`, `max`, `ifEmpty`, `isEmpty`, `days` (from one date to another) and `addDays`.
 */
export type ExpressionFunction =
  | 'add' | 'subtract' | 'multiply' | 'divide' | 'negate' | 'join'
  | 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'atLeast' | 'atMost'
  | 'if' | 'and' | 'or' | 'not' | 'round' | 'abs' | 'min' | 'max' | 'ifEmpty' | 'isEmpty' | 'days' | 'addDays';

/** A formula as plain data: a constant, a column by its id, a call, or an aggregate of `of` over a set of records. */
export type Expression =
  | { readonly kind: 'value'; readonly value: Scalar }
  | { readonly kind: 'column'; readonly id: string }
  | { readonly kind: 'call'; readonly fn: ExpressionFunction; readonly args: readonly Expression[] }
  /** Only in a calculated pivot value. */
  | { readonly kind: 'total'; readonly fn: AggregateFn | 'countUnique'; readonly of: Expression };

/** A column the user calculates from other columns, as a server gets it. */
export interface CalculatedField {
  /** What `sort`, `filters`, `where`, `group`, a pivot's fields and other expressions call it. */
  readonly id: string;
  readonly expression: Expression;
}

/** What a server computes of calculated columns. */
export interface CalculatedSupport {
  /** The functions it computes. A column that uses another one is not sent. */
  readonly functions: readonly ExpressionFunction[];
  /** The filters it applies to a calculated column. */
  readonly filter: readonly FilterSupport[];
  /** Whether it groups by the whole value of one (`'value'`), and by which calendar units. */
  readonly group?: readonly ('value' | BucketUnit)[];
}
